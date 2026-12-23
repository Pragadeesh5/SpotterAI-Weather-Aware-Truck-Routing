"""Application service orchestrating geocoding, routing, checkpoints, weather, risk, and ranking."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from recommendations.ranker import recommend_routes
from risk_engine.classifier import classify_checkpoint_risk, summarize_route_risk
from routing.checkpoints import generate_checkpoints
from routing.geocoding import geocode_address
from routing.provider import fetch_alternative_routes
from weather.provider import fetch_weather_for_checkpoints

from .models import RouteAnalysis

logger = logging.getLogger(__name__)

MAX_HEATMAP_POINTS_PER_ROUTE = 40
ROUTE_COLORS = ["#38BDF8", "#10B981", "#F59E0B"]


def _resolve_location(loc_data: dict[str, Any]) -> dict[str, Any]:
    if loc_data.get("lat") is not None and loc_data.get("lon") is not None:
        return {
            "name": loc_data["name"],
            "lat": round(float(loc_data["lat"]), 6),
            "lon": round(float(loc_data["lon"]), 6),
        }
    resolved = geocode_address(loc_data["name"])
    return {
        "name": resolved["display_name"],
        "lat": resolved["lat"],
        "lon": resolved["lon"],
    }


def _select_heatmap_indices(total: int, max_points: int = MAX_HEATMAP_POINTS_PER_ROUTE) -> set[int]:
    if total <= max_points:
        return set(range(total))
    indices = {0, total - 1}
    step = (total - 1) / float(max_points - 1)
    for i in range(1, max_points - 1):
        indices.add(int(round(i * step)))
    return indices


def _compute_bounds(routes: list[dict[str, Any]]) -> list[list[float]] | None:
    min_lon = float("inf")
    min_lat = float("inf")
    max_lon = float("-inf")
    max_lat = float("-inf")
    found = False
    for r in routes:
        for coord in r["geometry"].get("coordinates", []):
            lon, lat = coord[0], coord[1]
            min_lon = min(min_lon, lon)
            max_lon = max(max_lon, lon)
            min_lat = min(min_lat, lat)
            max_lat = max(max_lat, lat)
            found = True
    if not found:
        return None
    return [[round(min_lon, 6), round(min_lat, 6)], [round(max_lon, 6), round(max_lat, 6)]]


def analyze_truck_routes(validated_data: dict[str, Any]) -> dict[str, Any]:
    """Execute end-to-end weather-aware truck route analysis."""
    origin = _resolve_location(validated_data["origin"])
    destination = _resolve_location(validated_data["destination"])
    departure_dt = datetime.fromisoformat(
        validated_data["departure_datetime"].replace("Z", "+00:00")
    ).astimezone(timezone.utc)
    load_weight_lbs = float(validated_data["load_weight_lbs"])
    interval_miles = int(validated_data["sampling_interval_miles"])
    should_save = bool(validated_data.get("save_analysis", True))

    raw_routes, providers_used, routing_limitations = fetch_alternative_routes(
        origin_lat=origin["lat"],
        origin_lon=origin["lon"],
        dest_lat=destination["lat"],
        dest_lon=destination["lon"],
        target_count=3,
    )

    # Generate checkpoints for every route first so we can fetch weather in minimal batches
    all_checkpoints: list[dict[str, Any]] = []
    route_cp_slices: list[tuple[int, int]] = []
    max_eta_dt = departure_dt

    for route in raw_routes:
        cps = generate_checkpoints(
            coords_lon_lat=route["geometry"]["coordinates"],
            total_distance_miles=route["distance_miles"],
            total_duration_seconds=route["duration_seconds"],
            departure_dt=departure_dt,
            interval_miles=interval_miles,
        )
        start_idx = len(all_checkpoints)
        all_checkpoints.extend(cps)
        route_cp_slices.append((start_idx, len(all_checkpoints)))
        if cps:
            last_eta = datetime.fromisoformat(cps[-1]["eta_iso"].replace("Z", "+00:00"))
            if last_eta > max_eta_dt:
                max_eta_dt = last_eta

    # Fetch weather (ETA snapshot + 0-48h forecast relative to departure) in batches
    eta_snapshots, slider_series, weather_warnings = fetch_weather_for_checkpoints(
        checkpoints=all_checkpoints,
        slider_start_dt=departure_dt,
        max_eta_dt=max_eta_dt,
    )

    routes_out: list[dict[str, Any]] = []
    for idx, (route, (start_idx, end_idx)) in enumerate(zip(raw_routes, route_cp_slices)):
        route_cps = all_checkpoints[start_idx:end_idx]
        route_snaps = eta_snapshots[start_idx:end_idx]
        route_series = slider_series[start_idx:end_idx]
        heatmap_indices = _select_heatmap_indices(len(route_cps))

        enriched_cps: list[dict[str, Any]] = []
        heatmap_points: list[dict[str, Any]] = []

        for cp_idx, (cp, snap, series) in enumerate(zip(route_cps, route_snaps, route_series)):
            risk = classify_checkpoint_risk(
                wind_mph=snap.get("wind_speed_mph"),
                rain_in_hr=snap.get("rain_in_hr"),
                snow_in_hr=snap.get("snow_in_hr"),
                load_lbs=load_weight_lbs,
            )
            enriched_cp = {
                **cp,
                "weather": snap,
                "risk": risk.to_dict(),
            }
            enriched_cps.append(enriched_cp)

            if cp_idx in heatmap_indices and series:
                classified_series = []
                for pt in series:
                    pt_risk = classify_checkpoint_risk(
                        wind_mph=pt.get("w"),
                        rain_in_hr=pt.get("r"),
                        snow_in_hr=pt.get("s"),
                        load_lbs=load_weight_lbs,
                    )
                    classified_series.append(
                        {
                            "h": pt["h"],
                            "ts": pt["ts"],
                            "w": pt["w"],
                            "r": pt["r"],
                            "s": pt["s"],
                            "t": pt["t"],
                            "level": pt_risk.level,
                            "score": pt_risk.score,
                        }
                    )
                heatmap_points.append(
                    {
                        "lat": cp["lat"],
                        "lon": cp["lon"],
                        "distance_miles": cp["distance_miles"],
                        "series": classified_series,
                    }
                )

        risk_summary = summarize_route_risk(enriched_cps)
        eta_dt = departure_dt + timedelta(seconds=route["duration_seconds"])

        routes_out.append(
            {
                "id": route["id"],
                "name": route["name"],
                "color": ROUTE_COLORS[idx % len(ROUTE_COLORS)],
                "provider": route["provider"],
                "summary": route["summary"],
                "distance_miles": route["distance_miles"],
                "duration_seconds": route["duration_seconds"],
                "eta_iso": eta_dt.isoformat(),
                "geometry": route["geometry"],
                "steps": route["steps"],
                "checkpoints": enriched_cps,
                "heatmap_points": heatmap_points,
                "risk_summary": risk_summary,
                "checkpoint_count": len(enriched_cps),
            }
        )

    recommendation = recommend_routes(routes_out)

    limitations = list(routing_limitations)
    limitations.append(
        "Weather heatmap is rendered from checkpoint-interpolated hourly Open-Meteo forecast data "
        "(Open-Meteo does not provide native radar raster tiles)."
    )

    result: dict[str, Any] = {
        "analysis_id": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "request": {
            "origin": origin,
            "destination": destination,
            "departure_datetime": departure_dt.isoformat(),
            "load_weight_lbs": load_weight_lbs,
            "sampling_interval_miles": interval_miles,
        },
        "routes": routes_out,
        "recommendation": recommendation,
        "bounds": _compute_bounds(routes_out),
        "meta": {
            "routing_providers": providers_used,
            "weather_provider": "open-meteo",
            "geocoding_provider": "photon (nominatim fallback)",
            "heatmap_type": "checkpoint_interpolated",
            "forecast_horizon_hours": 48,
            "limitations": limitations,
            "warnings": weather_warnings,
        },
    }

    if should_save:
        try:
            best_id = recommendation.get("least_severe_route_id")
            best_route = next((r for r in routes_out if r["id"] == best_id), routes_out[0])
            record = RouteAnalysis.objects.create(
                origin_name=origin["name"],
                origin_lat=origin["lat"],
                origin_lon=origin["lon"],
                destination_name=destination["name"],
                destination_lat=destination["lat"],
                destination_lon=destination["lon"],
                departure_iso=departure_dt.isoformat(),
                load_weight_lbs=load_weight_lbs,
                sampling_interval_miles=interval_miles,
                route_count=len(routes_out),
                recommended_route_name=best_route["name"],
                recommended_distance_miles=best_route["distance_miles"],
                recommended_duration_seconds=best_route["duration_seconds"],
                recommended_avg_risk=best_route["risk_summary"]["avg_risk"],
                recommended_status=best_route["risk_summary"]["overall_status"],
                has_no_travel=any(r["risk_summary"]["has_no_travel"] for r in routes_out),
                payload=result,
            )
            result["analysis_id"] = record.id
            result["created_at"] = record.created_at.isoformat()
            # Keep payload's own analysis_id in sync
            record.payload["analysis_id"] = record.id
            record.save(update_fields=["payload"])
        except Exception as exc:
            logger.warning("Could not persist route analysis: %s", exc)

    return result
