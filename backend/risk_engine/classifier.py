"""Weather and load-adjusted risk classification engine.

Implements the exact Spotter AI Weather-Aware Truck Routing thresholds:

Wind (mph):
    Low:       < 25
    Moderate:  25-34   (25 <= w < 35)
    High:      35-44   (35 <= w < 45)
    Severe:    45-54   (45 <= w < 55)
    No Travel: >= 55

Rain (in/hr):
    Low:       < 0.10
    Moderate:  0.10-0.25  (0.10 <= r < 0.25)
    High:      0.25-0.50  (0.25 <= r < 0.50)
    Severe:    0.50-1.00  (0.50 <= r <= 1.00)
    No Travel: > 1.00

Snow (in/hr):
    Low:       < 0.5
    Moderate:  0.5-1.0    (0.5 <= s < 1.0)
    High:      1.0-2.0    (1.0 <= s < 2.0)
    Severe:    2.0-3.0    (2.0 <= s <= 3.0)
    No Travel: > 3.0

Load rules (applied after combining wind, rain, and snow risks):
    - Wind >= 55 mph: No Travel for any load.
    - Wind 45-54 mph AND load > 30,000 lb: No Travel.
    - Wind 35-44 mph AND load > 40,000 lb: Severe.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from enum import IntEnum
from typing import Any


class RiskLevel(IntEnum):
    UNKNOWN = -1
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return {
            RiskLevel.UNKNOWN: "Unknown",
            RiskLevel.LOW: "Low",
            RiskLevel.MODERATE: "Moderate",
            RiskLevel.HIGH: "High",
            RiskLevel.SEVERE: "Severe",
            RiskLevel.NO_TRAVEL: "No Travel",
        }[self]

    @property
    def key(self) -> str:
        return {
            RiskLevel.UNKNOWN: "unknown",
            RiskLevel.LOW: "low",
            RiskLevel.MODERATE: "moderate",
            RiskLevel.HIGH: "high",
            RiskLevel.SEVERE: "severe",
            RiskLevel.NO_TRAVEL: "no_travel",
        }[self]

    @property
    def score(self) -> float | None:
        """Normalized 0-100 risk score for averaging and display."""
        return {
            RiskLevel.UNKNOWN: None,
            RiskLevel.LOW: 0.0,
            RiskLevel.MODERATE: 25.0,
            RiskLevel.HIGH: 50.0,
            RiskLevel.SEVERE: 75.0,
            RiskLevel.NO_TRAVEL: 100.0,
        }[self]


@dataclass(frozen=True)
class CheckpointRiskResult:
    wind_risk: str
    rain_risk: str
    snow_risk: str
    base_risk: str
    level: str
    level_label: str
    rank: int
    score: float | None
    load_rule_applied: str | None
    primary_hazard: str
    missing_fields: list[str]
    is_partial_data: bool

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def classify_wind(wind_mph: float | None) -> RiskLevel:
    if wind_mph is None:
        return RiskLevel.UNKNOWN
    if wind_mph >= 55.0:
        return RiskLevel.NO_TRAVEL
    if wind_mph >= 45.0:
        return RiskLevel.SEVERE
    if wind_mph >= 35.0:
        return RiskLevel.HIGH
    if wind_mph >= 25.0:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_rain(rain_in_hr: float | None) -> RiskLevel:
    if rain_in_hr is None:
        return RiskLevel.UNKNOWN
    if rain_in_hr > 1.00:
        return RiskLevel.NO_TRAVEL
    if rain_in_hr >= 0.50:
        return RiskLevel.SEVERE
    if rain_in_hr >= 0.25:
        return RiskLevel.HIGH
    if rain_in_hr >= 0.10:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_snow(snow_in_hr: float | None) -> RiskLevel:
    if snow_in_hr is None:
        return RiskLevel.UNKNOWN
    if snow_in_hr > 3.0:
        return RiskLevel.NO_TRAVEL
    if snow_in_hr >= 2.0:
        return RiskLevel.SEVERE
    if snow_in_hr >= 1.0:
        return RiskLevel.HIGH
    if snow_in_hr >= 0.5:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def apply_load_rules(
    base_level: RiskLevel,
    wind_mph: float | None,
    load_lbs: float,
) -> tuple[RiskLevel, str | None]:
    """Apply truck load weight escalation rules without ever downgrading risk."""
    if wind_mph is None:
        return base_level, None

    if wind_mph >= 55.0:
        return RiskLevel.NO_TRAVEL, "Wind ≥ 55 mph: No Travel for any load."

    if 45.0 <= wind_mph < 55.0 and load_lbs > 30000.0:
        return (
            RiskLevel.NO_TRAVEL,
            f"Wind 45–54 mph ({wind_mph:.1f} mph) with load > 30,000 lb ({load_lbs:,.0f} lb): escalated to No Travel.",
        )

    if 35.0 <= wind_mph < 45.0 and load_lbs > 40000.0:
        if base_level < RiskLevel.SEVERE:
            return (
                RiskLevel.SEVERE,
                f"Wind 35–44 mph ({wind_mph:.1f} mph) with load > 40,000 lb ({load_lbs:,.0f} lb): escalated to Severe.",
            )
        return (
            base_level,
            f"Wind 35–44 mph ({wind_mph:.1f} mph) with load > 40,000 lb ({load_lbs:,.0f} lb) triggers Severe threshold.",
        )

    return base_level, None


def classify_checkpoint_risk(
    wind_mph: float | None,
    rain_in_hr: float | None,
    snow_in_hr: float | None,
    load_lbs: float,
) -> CheckpointRiskResult:
    """Compute full weather + load risk assessment for a single checkpoint."""
    missing_fields: list[str] = []
    if wind_mph is None:
        missing_fields.append("wind_speed_mph")
    if rain_in_hr is None:
        missing_fields.append("rain_in_hr")
    if snow_in_hr is None:
        missing_fields.append("snow_in_hr")

    wind_level = classify_wind(wind_mph)
    rain_level = classify_rain(rain_in_hr)
    snow_level = classify_snow(snow_in_hr)

    known_levels = [
        ("wind", wind_level),
        ("rain", rain_level),
        ("snow", snow_level),
    ]
    available = [(name, lvl) for name, lvl in known_levels if lvl != RiskLevel.UNKNOWN]

    if not available:
        return CheckpointRiskResult(
            wind_risk=wind_level.key,
            rain_risk=rain_level.key,
            snow_risk=snow_level.key,
            base_risk=RiskLevel.UNKNOWN.key,
            level=RiskLevel.UNKNOWN.key,
            level_label=RiskLevel.UNKNOWN.label,
            rank=int(RiskLevel.UNKNOWN),
            score=None,
            load_rule_applied=None,
            primary_hazard="none",
            missing_fields=missing_fields,
            is_partial_data=False,
        )

    base_level = max(lvl for _, lvl in available)
    final_level, load_rule = apply_load_rules(base_level, wind_mph, load_lbs)

    if final_level == RiskLevel.LOW:
        primary_hazard = "clear"
    elif load_rule and final_level > base_level:
        primary_hazard = "wind_load"
    else:
        # Prefer wind first if tied when load rule active, otherwise highest contributing hazard.
        top_hazards = [name for name, lvl in available if lvl == base_level]
        primary_hazard = top_hazards[0] if top_hazards else "none"

    return CheckpointRiskResult(
        wind_risk=wind_level.key,
        rain_risk=rain_level.key,
        snow_risk=snow_level.key,
        base_risk=base_level.key,
        level=final_level.key,
        level_label=final_level.label,
        rank=int(final_level),
        score=final_level.score,
        load_rule_applied=load_rule,
        primary_hazard=primary_hazard,
        missing_fields=missing_fields,
        is_partial_data=bool(missing_fields),
    )


def summarize_route_risk(checkpoints: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate segment-weighted risk mileage and overall status for a route."""
    totals = {
        "low_miles": 0.0,
        "moderate_miles": 0.0,
        "high_miles": 0.0,
        "severe_miles": 0.0,
        "no_travel_miles": 0.0,
        "unknown_miles": 0.0,
    }
    weighted_score_sum = 0.0
    known_miles = 0.0
    worst_rank = int(RiskLevel.UNKNOWN)
    missing_checkpoints = 0

    max_wind = None
    max_rain = None
    max_snow = None

    for cp in checkpoints:
        seg_miles = float(cp.get("segment_miles", 0.0))
        risk = cp.get("risk", {})
        level_key = risk.get("level", "unknown")
        rank = int(risk.get("rank", -1))
        score = risk.get("score")

        if level_key == "low":
            totals["low_miles"] += seg_miles
        elif level_key == "moderate":
            totals["moderate_miles"] += seg_miles
        elif level_key == "high":
            totals["high_miles"] += seg_miles
        elif level_key == "severe":
            totals["severe_miles"] += seg_miles
        elif level_key == "no_travel":
            totals["no_travel_miles"] += seg_miles
        else:
            totals["unknown_miles"] += seg_miles

        if score is not None and seg_miles > 0:
            weighted_score_sum += float(score) * seg_miles
            known_miles += seg_miles

        if rank > worst_rank:
            worst_rank = rank

        if risk.get("level") == "unknown" or risk.get("is_partial_data"):
            missing_checkpoints += 1

        weather = cp.get("weather") or {}
        if weather.get("wind_speed_mph") is not None:
            w = float(weather["wind_speed_mph"])
            max_wind = w if max_wind is None else max(max_wind, w)
        if weather.get("rain_in_hr") is not None:
            r = float(weather["rain_in_hr"])
            max_rain = r if max_rain is None else max(max_rain, r)
        if weather.get("snow_in_hr") is not None:
            s = float(weather["snow_in_hr"])
            max_snow = s if max_snow is None else max(max_snow, s)

    avg_risk = round(weighted_score_sum / known_miles, 2) if known_miles > 0 else None
    overall_level = RiskLevel(worst_rank) if worst_rank >= 0 else RiskLevel.UNKNOWN

    return {
        "low_miles": round(totals["low_miles"], 2),
        "moderate_miles": round(totals["moderate_miles"], 2),
        "high_miles": round(totals["high_miles"], 2),
        "severe_miles": round(totals["severe_miles"], 2),
        "no_travel_miles": round(totals["no_travel_miles"], 2),
        "unknown_miles": round(totals["unknown_miles"], 2),
        "avg_risk": avg_risk,
        "overall_status": overall_level.key,
        "overall_status_label": overall_level.label,
        "has_no_travel": totals["no_travel_miles"] > 0,
        "has_missing_data": missing_checkpoints > 0,
        "missing_checkpoints": missing_checkpoints,
        "max_wind_mph": round(max_wind, 1) if max_wind is not None else None,
        "max_rain_in_hr": round(max_rain, 3) if max_rain is not None else None,
        "max_snow_in_hr": round(max_snow, 3) if max_snow is not None else None,
    }
