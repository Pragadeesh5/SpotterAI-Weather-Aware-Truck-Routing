"""Multi-provider routing service returning up to 3 distinct real road alternatives.

Provider strategy:
  1. Optional OpenRouteService (when ORS_API_KEY is configured).
  2. Primary zero-config: OSRM public API (`alternatives=3`).
  3. Zero-config supplement: Valhalla public API (`alternates=2`) if fewer than 3
     distinct real routes were found by the primary provider.

Routes are deduplicated by geometric midpoint/distance similarity so the engine never
presents duplicated routes as alternatives. If fewer than 3 distinct real road routes
exist for a corridor, the limitation is returned explicitly.
"""

from __future__ import annotations

import logging
import math
from typing import Any

import requests
from django.conf import settings

from .checkpoints import haversine_miles

logger = logging.getLogger(__name__)

METERS_TO_MILES = 0.000621371192


class RoutingError(Exception):
    """Raised when no routing provider can calculate a route."""


def _decode_polyline(encoded: str, precision: int = 6) -> list[list[float]]:
    """Decode an encoded polyline into GeoJSON [lon, lat] coordinates."""
    coords: list[list[float]] = []
    index = 0
    lat = 0
    lon = 0
    factor = 10 ** precision

    while index < len(encoded):
        result = 0
        shift = 0
        while True:
            b = ord(encoded[index]) - 63
            index += 1
            result |= (b & 0x1F) << shift
            shift += 5
            if b < 0x20:
                break
        dlat = ~(result >> 1) if (result & 1) else (result >> 1)
        lat += dlat

        result = 0
        shift = 0
        while True:
            b = ord(encoded[index]) - 63
            index += 1
            result |= (b & 0x1F) << shift
            shift += 5
            if b < 0x20:
                break
        dlon = ~(result >> 1) if (result & 1) else (result >> 1)
        lon += dlon

        coords.append([round(lon / factor, 6), round(lat / factor, 6)])

    return coords


def _sample_signature(coords: list[list[float]], samples: int = 7) -> list[tuple[float, float]]:
    """Sample evenly spaced (lat, lon) points along a route for similarity comparison."""
    n = len(coords)
    if n == 0:
        return []
    if n <= samples:
        return [(c[1], c[0]) for c in coords]
    return [
        (coords[int(round(i * (n - 1) / (samples - 1)))][1],
         coords[int(round(i * (n - 1) / (samples - 1)))][0])
        for i in range(samples)
    ]


def _is_duplicate_route(candidate: dict[str, Any], existing: list[dict[str, Any]]) -> bool:
    """Detect whether candidate follows effectively the same corridor as an existing route."""
    cand_sig = _sample_signature(candidate["geometry"]["coordinates"])
    cand_dist = candidate["distance_miles"]
    if not cand_sig:
        return True

    for other in existing:
        other_dist = other["distance_miles"]
        dist_diff_ratio = abs(cand_dist - other_dist) / max(other_dist, 1.0)
        other_sig = _sample_signature(other["geometry"]["coordinates"])
        if len(cand_sig) != len(other_sig):
            continue
        diffs = [
            haversine_miles(a[0], a[1], b[0], b[1])
            for a, b in zip(cand_sig, other_sig)
        ]
        avg_sep = sum(diffs) / len(diffs)
        max_sep = max(diffs)
        # Adaptive corridor threshold based on total trip distance
        sep_threshold = max(0.75, min(5.0, cand_dist * 0.02))
        if dist_diff_ratio < 0.015 and avg_sep < sep_threshold and max_sep < sep_threshold * 2.2:
            return True
    return False


def _format_osrm_steps(legs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    steps_out: list[dict[str, Any]] = []
    for leg in legs:
        for step in leg.get("steps", [])[:40]:
            maneuver = step.get("maneuver", {})
            name = (step.get("name") or "").strip()
            ref = (step.get("ref") or "").strip()
            m_type = maneuver.get("type", "").replace("_", " ").title()
            mod = maneuver.get("modifier", "")
            road = f"{name} ({ref})" if name and ref else (name or ref or "road")
            if m_type == "Depart":
                instruction = f"Depart via {road}"
            elif m_type == "Arrive":
                instruction = "Arrive at destination"
            elif mod:
                instruction = f"{m_type} {mod} onto {road}"
            else:
                instruction = f"{m_type} onto {road}"
            steps_out.append(
                {
                    "instruction": instruction.strip(),
                    "distance_miles": round(step.get("distance", 0.0) * METERS_TO_MILES, 2),
                    "duration_seconds": int(round(step.get("duration", 0.0))),
                    "road_name": name or ref,
                }
            )
    return steps_out[:25]


def _extract_major_roads(steps: list[dict[str, Any]]) -> str:
    roads: list[str] = []
    for s in sorted(steps, key=lambda x: x.get("distance_miles", 0), reverse=True):
        rn = (s.get("road_name") or "").strip()
        if rn and rn not in roads:
            roads.append(rn)
        if len(roads) >= 2:
            break
    return " / ".join(roads) if roads else "Primary Corridor"


def _fetch_osrm_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[dict[str, Any]]:
    url = (
        f"{settings.OSRM_BASE_URL}/route/v1/driving/"
        f"{origin_lon},{origin_lat};{dest_lon},{dest_lat}"
    )
    params = {
        "alternatives": "3",
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
    }
    resp = requests.get(
        url,
        params=params,
        headers={"User-Agent": settings.GEOCODING_USER_AGENT},
        timeout=settings.EXTERNAL_API_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    data = resp.json()
    if data.get("code") != "Ok" or not data.get("routes"):
        raise RoutingError(data.get("message") or "OSRM returned no routes.")

    out: list[dict[str, Any]] = []
    for r in data["routes"]:
        geom = r.get("geometry")
        if not geom or not geom.get("coordinates"):
            continue
        steps = _format_osrm_steps(r.get("legs", []))
        leg_summary = ""
        if r.get("legs"):
            leg_summary = (r["legs"][0].get("summary") or "").strip()
        out.append(
            {
                "provider": "osrm",
                "summary": leg_summary or _extract_major_roads(steps),
                "distance_miles": round(float(r["distance"]) * METERS_TO_MILES, 2),
                "duration_seconds": int(round(float(r["duration"]))),
                "geometry": geom,
                "steps": steps,
            }
        )
    return out


def _fetch_valhalla_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[dict[str, Any]]:
    url = f"{settings.VALHALLA_BASE_URL}/route"
    payload = {
        "locations": [
            {"lat": origin_lat, "lon": origin_lon},
            {"lat": dest_lat, "lon": dest_lon},
        ],
        "costing": "auto",
        "alternates": 2,
        "directions_options": {"units": "miles"},
    }
    resp = requests.post(
        url,
        json=payload,
        headers={"User-Agent": settings.GEOCODING_USER_AGENT},
        timeout=settings.EXTERNAL_API_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    data = resp.json()

    trips: list[dict[str, Any]] = []
    if data.get("trip"):
        trips.append(data["trip"])
    for alt in data.get("alternates", []):
        if alt.get("trip"):
            trips.append(alt["trip"])

    out: list[dict[str, Any]] = []
    for trip in trips:
        legs = trip.get("legs", [])
        if not legs:
            continue
        shape = legs[0].get("shape", "")
        coords = _decode_polyline(shape, precision=6)
        if len(coords) < 2:
            continue
        summary = trip.get("summary", {})
        dist_miles = float(summary.get("length", 0.0))
        duration_sec = int(round(float(summary.get("time", 0.0))))

        steps_out: list[dict[str, Any]] = []
        for m in legs[0].get("maneuvers", [])[:25]:
            names = m.get("street_names") or []
            steps_out.append(
                {
                    "instruction": m.get("instruction", "Continue"),
                    "distance_miles": round(float(m.get("length", 0.0)), 2),
                    "duration_seconds": int(round(float(m.get("time", 0.0)))),
                    "road_name": names[0] if names else "",
                }
            )
        out.append(
            {
                "provider": "valhalla",
                "summary": _extract_major_roads(steps_out),
                "distance_miles": round(dist_miles, 2),
                "duration_seconds": duration_sec,
                "geometry": {"type": "LineString", "coordinates": coords},
                "steps": steps_out,
            }
        )
    return out


def _fetch_ors_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
) -> list[dict[str, Any]]:
    api_key = settings.ORS_API_KEY
    if not api_key:
        return []
    url = "https://api.openrouteservice.org/v2/directions/driving-hgv/geojson"
    payload = {
        "coordinates": [[origin_lon, origin_lat], [dest_lon, dest_lat]],
        "alternative_routes": {
            "target_count": 3,
            "weight_factor": 1.6,
            "share_factor": 0.65,
        },
        "instructions": True,
        "units": "mi",
    }
    resp = requests.post(
        url,
        json=payload,
        headers={
            "Authorization": api_key,
            "Content-Type": "application/json",
            "User-Agent": settings.GEOCODING_USER_AGENT,
        },
        timeout=settings.EXTERNAL_API_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    data = resp.json()

    out: list[dict[str, Any]] = []
    for feat in data.get("features", []):
        props = feat.get("properties", {})
        summary = props.get("summary", {})
        steps_out: list[dict[str, Any]] = []
        for seg in props.get("segments", []):
            for st in seg.get("steps", [])[:25]:
                steps_out.append(
                    {
                        "instruction": st.get("instruction", "Continue"),
                        "distance_miles": round(float(st.get("distance", 0.0)), 2),
                        "duration_seconds": int(round(float(st.get("duration", 0.0)))),
                        "road_name": st.get("name", "") if st.get("name") != "-" else "",
                    }
                )
        out.append(
            {
                "provider": "openrouteservice",
                "summary": _extract_major_roads(steps_out),
                "distance_miles": round(float(summary.get("distance", 0.0)), 2),
                "duration_seconds": int(round(float(summary.get("duration", 0.0)))),
                "geometry": feat["geometry"],
                "steps": steps_out[:25],
            }
        )
    return out


def fetch_alternative_routes(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
    target_count: int = 3,
) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    """Fetch up to `target_count` distinct real routes.

    Returns (routes, providers_used, limitations).
    """
    collected: list[dict[str, Any]] = []
    providers_used: list[str] = []
    limitations: list[str] = []
    errors: list[str] = []

    def _merge(candidates: list[dict[str, Any]], provider_name: str) -> None:
        added = 0
        for cand in candidates:
            if len(collected) >= target_count:
                break
            if not _is_duplicate_route(cand, collected):
                collected.append(cand)
                added += 1
        if added > 0 and provider_name not in providers_used:
            providers_used.append(provider_name)

    # 1. Optional OpenRouteService if API key is provided
    if settings.ORS_API_KEY:
        try:
            ors_routes = _fetch_ors_routes(origin_lat, origin_lon, dest_lat, dest_lon)
            _merge(ors_routes, "openrouteservice")
        except Exception as exc:
            logger.warning("OpenRouteService failed: %s", exc)
            errors.append(f"OpenRouteService: {exc}")

    # 2. Primary zero-config provider: OSRM
    if len(collected) < target_count:
        try:
            osrm_routes = _fetch_osrm_routes(origin_lat, origin_lon, dest_lat, dest_lon)
            _merge(osrm_routes, "osrm")
        except Exception as exc:
            logger.warning("OSRM routing failed: %s", exc)
            errors.append(f"OSRM: {exc}")

    # 3. Supplement with Valhalla if fewer than 3 distinct routes
    if len(collected) < target_count:
        try:
            valhalla_routes = _fetch_valhalla_routes(origin_lat, origin_lon, dest_lat, dest_lon)
            _merge(valhalla_routes, "valhalla")
        except Exception as exc:
            logger.warning("Valhalla routing failed: %s", exc)
            errors.append(f"Valhalla: {exc}")

    if not collected:
        raise RoutingError(
            "Unable to compute driving routes from any configured provider. "
            + ("; ".join(errors) if errors else "No routes found.")
        )

    # Assign stable IDs and clear names
    for idx, route in enumerate(collected, start=1):
        route["id"] = f"route-{idx}"
        route["name"] = f"Route {idx}"
        # Validate monotonic duration sanity (guard against NaN)
        if not math.isfinite(route["duration_seconds"]) or route["duration_seconds"] < 0:
            route["duration_seconds"] = 0

    if len(collected) < target_count:
        limitations.append(
            f"Only {len(collected)} distinct real road route(s) were returned by "
            f"{', '.join(providers_used).upper()} for this corridor (target: {target_count}). "
            "No routes were duplicated to artificially reach 3 alternatives."
        )

    return collected, providers_used, limitations
