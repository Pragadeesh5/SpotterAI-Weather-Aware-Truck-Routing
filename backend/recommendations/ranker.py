"""Deterministic lexicographical route recommendation engine.

Priority order:
    Safety guard: Routes containing No Travel segments are NEVER marked as safe.
                  A travelable route always ranks ahead of a No Travel route.
    1. Fewest Severe miles
    2. Fewest High miles
    3. Lowest average risk
    4. Shortest travel time (duration_seconds)
"""

from __future__ import annotations

from typing import Any


def _format_duration(seconds: float) -> str:
    total_minutes = int(round(seconds / 60))
    hours, minutes = divmod(total_minutes, 60)
    if hours > 0:
        return f"{hours}h {minutes}m"
    return f"{minutes}m"


def route_sort_key(route: dict[str, Any]) -> tuple[int, float, float, float, float, float]:
    """Build deterministic lexicographical comparison key."""
    summary = route["risk_summary"]
    no_travel_miles = float(summary.get("no_travel_miles", 0.0))
    severe_miles = float(summary.get("severe_miles", 0.0))
    high_miles = float(summary.get("high_miles", 0.0))
    avg_risk = summary.get("avg_risk")
    # Treat completely missing average risk conservatively (after known low scores, before worst case)
    avg_risk_val = float(avg_risk) if avg_risk is not None else 101.0
    duration_seconds = float(route["duration_seconds"])

    return (
        1 if no_travel_miles > 0 else 0,
        round(no_travel_miles, 4),
        round(severe_miles, 4),
        round(high_miles, 4),
        round(avg_risk_val, 4),
        round(duration_seconds, 2),
    )


def _explain_win(winner: dict[str, Any], runner_up: dict[str, Any] | None) -> tuple[str, str]:
    """Determine the exact deciding criterion and human-readable explanation."""
    ws = winner["risk_summary"]
    if runner_up is None:
        if ws["has_no_travel"]:
            return (
                "no_travel_warning",
                f"Only one route was returned, and it includes {ws['no_travel_miles']:.1f} mi of No Travel conditions. Delay departure or adjust route.",
            )
        return (
            "only_route",
            f"Only one distinct route was returned by the routing provider ({ws['severe_miles']:.1f} mi Severe, {ws['high_miles']:.1f} mi High).",
        )

    rs = runner_up["risk_summary"]

    if ws["has_no_travel"] and rs["has_no_travel"]:
        return (
            "all_no_travel",
            f"All available routes contain No Travel conditions. {winner['name']} has the least No Travel exposure ({ws['no_travel_miles']:.1f} mi vs {rs['no_travel_miles']:.1f} mi), but is NOT safe to depart.",
        )

    if not ws["has_no_travel"] and rs["has_no_travel"]:
        return (
            "avoids_no_travel",
            f"{winner['name']} avoids No Travel conditions present on {runner_up['name']} ({rs['no_travel_miles']:.1f} mi).",
        )

    if round(ws["severe_miles"], 4) < round(rs["severe_miles"], 4):
        return (
            "fewest_severe_miles",
            f"{winner['name']} has the fewest Severe weather miles ({ws['severe_miles']:.1f} mi vs {rs['severe_miles']:.1f} mi on {runner_up['name']}).",
        )

    if round(ws["high_miles"], 4) < round(rs["high_miles"], 4):
        return (
            "fewest_high_miles",
            f"Tied on Severe miles ({ws['severe_miles']:.1f} mi); {winner['name']} has fewer High-risk miles ({ws['high_miles']:.1f} mi vs {rs['high_miles']:.1f} mi on {runner_up['name']}).",
        )

    w_avg = ws.get("avg_risk")
    r_avg = rs.get("avg_risk")
    if w_avg is not None and r_avg is not None and round(w_avg, 4) < round(r_avg, 4):
        return (
            "lowest_avg_risk",
            f"Tied on Severe ({ws['severe_miles']:.1f} mi) and High ({ws['high_miles']:.1f} mi) miles; {winner['name']} has lower average risk ({w_avg:.1f}% vs {r_avg:.1f}%).",
        )

    if round(winner["duration_seconds"], 2) < round(runner_up["duration_seconds"], 2):
        return (
            "shortest_travel_time",
            f"Tied on weather risk metrics; {winner['name']} is faster ({_format_duration(winner['duration_seconds'])} vs {_format_duration(runner_up['duration_seconds'])}).",
        )

    return (
        "tie_break_order",
        f"{winner['name']} ties with {runner_up['name']} across all weather risk and travel time metrics.",
    )


def recommend_routes(routes: list[dict[str, Any]]) -> dict[str, Any]:
    """Rank routes deterministically and attach recommendation metadata and warnings."""
    if not routes:
        return {
            "recommended_route_id": None,
            "is_safe_recommendation": False,
            "deciding_factor": "none",
            "reason": "No routes available to evaluate.",
            "safety_warnings": [],
            "ranking": [],
        }

    ranked = sorted(routes, key=route_sort_key)
    winner = ranked[0]
    runner_up = ranked[1] if len(ranked) > 1 else None

    deciding_factor, reason = _explain_win(winner, runner_up)
    all_have_no_travel = all(r["risk_summary"]["has_no_travel"] for r in ranked)
    any_has_no_travel = any(r["risk_summary"]["has_no_travel"] for r in ranked)

    safety_warnings: list[str] = []
    if all_have_no_travel:
        safety_warnings.append(
            "CRITICAL: Every available route contains No Travel weather segments. Do not dispatch until conditions improve."
        )
    elif any_has_no_travel:
        flagged = [
            f"{r['name']} ({r['risk_summary']['no_travel_miles']:.1f} mi)"
            for r in ranked
            if r["risk_summary"]["has_no_travel"]
        ]
        safety_warnings.append(
            f"No Travel hazard detected on: {', '.join(flagged)}. These routes are unsafe for the selected departure and load weight."
        )

    for r in ranked:
        if r["risk_summary"].get("has_missing_data"):
            safety_warnings.append(
                f"{r['name']} has incomplete weather forecast data at {r['risk_summary']['missing_checkpoints']} checkpoint(s). Missing values were not fabricated."
            )

    for idx, r in enumerate(ranked, start=1):
        r["rank"] = idx
        is_best = r["id"] == winner["id"]
        if is_best and not r["risk_summary"]["has_no_travel"]:
            r["is_recommended"] = True
            r["recommendation_label"] = "Recommended"
        elif is_best and all_have_no_travel:
            r["is_recommended"] = False
            r["recommendation_label"] = "Least Severe (No Travel)"
        elif r["risk_summary"]["has_no_travel"]:
            r["is_recommended"] = False
            r["recommendation_label"] = "No Travel Warning"
        else:
            r["is_recommended"] = False
            r["recommendation_label"] = f"Option #{idx}"

    return {
        "recommended_route_id": winner["id"] if not all_have_no_travel else None,
        "least_severe_route_id": winner["id"],
        "is_safe_recommendation": not all_have_no_travel,
        "deciding_factor": deciding_factor,
        "reason": reason,
        "safety_warnings": safety_warnings,
        "ranking": [
            {
                "route_id": r["id"],
                "name": r["name"],
                "rank": r["rank"],
                "no_travel_miles": r["risk_summary"]["no_travel_miles"],
                "severe_miles": r["risk_summary"]["severe_miles"],
                "high_miles": r["risk_summary"]["high_miles"],
                "avg_risk": r["risk_summary"]["avg_risk"],
                "duration_seconds": r["duration_seconds"],
                "is_recommended": r["is_recommended"],
            }
            for r in ranked
        ],
    }
