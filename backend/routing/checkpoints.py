"""Geodesic checkpoint generation, ETA interpolation, and segment mileage allocation."""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Any

EARTH_RADIUS_MILES = 3958.7613


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two lat/lon points in statute miles."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_MILES * c


def cumulative_distances_miles(coords_lon_lat: list[list[float]]) -> list[float]:
    """Compute cumulative distance in miles along a GeoJSON [lon, lat] polyline."""
    if not coords_lon_lat:
        return []
    distances = [0.0]
    for i in range(1, len(coords_lon_lat)):
        lon1, lat1 = coords_lon_lat[i - 1][0], coords_lon_lat[i - 1][1]
        lon2, lat2 = coords_lon_lat[i][0], coords_lon_lat[i][1]
        distances.append(distances[-1] + haversine_miles(lat1, lon1, lat2, lon2))
    return distances


def _interpolate_point(
    coords_lon_lat: list[list[float]],
    cum_dist: list[float],
    target_miles: float,
) -> tuple[float, float]:
    """Return (lat, lon) linearly interpolated at target_miles along the polyline."""
    if target_miles <= 0 or len(coords_lon_lat) == 1:
        return coords_lon_lat[0][1], coords_lon_lat[0][0]
    total = cum_dist[-1]
    if target_miles >= total:
        return coords_lon_lat[-1][1], coords_lon_lat[-1][0]

    # Binary search for enclosing segment
    lo, hi = 0, len(cum_dist) - 1
    while lo < hi - 1:
        mid = (lo + hi) // 2
        if cum_dist[mid] <= target_miles:
            lo = mid
        else:
            hi = mid

    seg_start = cum_dist[lo]
    seg_end = cum_dist[hi]
    seg_len = seg_end - seg_start
    if seg_len <= 1e-9:
        return coords_lon_lat[lo][1], coords_lon_lat[lo][0]

    t = (target_miles - seg_start) / seg_len
    lon1, lat1 = coords_lon_lat[lo][0], coords_lon_lat[lo][1]
    lon2, lat2 = coords_lon_lat[hi][0], coords_lon_lat[hi][1]
    return lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t


def generate_checkpoints(
    coords_lon_lat: list[list[float]],
    total_distance_miles: float,
    total_duration_seconds: float,
    departure_dt: datetime,
    interval_miles: int,
) -> list[dict[str, Any]]:
    """Sample checkpoints along the actual route geometry every `interval_miles`.

    Includes the origin (0 mi) and destination (total distance). Assigns each checkpoint
    a representative `segment_miles` using midpoint Voronoi partitioning so that the sum
    of all `segment_miles` equals the exact `total_distance_miles`.
    """
    if not coords_lon_lat or len(coords_lon_lat) < 2:
        raise ValueError("Route geometry must contain at least 2 coordinates.")
    if interval_miles not in (10, 25, 50):
        raise ValueError("interval_miles must be one of 10, 25, or 50.")

    cum_dist = cumulative_distances_miles(coords_lon_lat)
    geom_total = cum_dist[-1]
    route_total = max(float(total_distance_miles), 0.0)
    if route_total <= 0.0:
        route_total = geom_total

    # Build target distance markers along route_total
    marker_miles: list[float] = [0.0]
    step = float(interval_miles)
    while step < route_total - 0.5:
        marker_miles.append(round(step, 3))
        step += float(interval_miles)
    if route_total > 0.0:
        marker_miles.append(round(route_total, 3))

    # Scale route distances onto geometry length to handle tiny provider discrepancies
    scale = (geom_total / route_total) if route_total > 0 else 1.0

    # Compute midpoint segment coverage so sum(segment_miles) == route_total
    checkpoints: list[dict[str, Any]] = []
    n = len(marker_miles)
    for idx, dist_mi in enumerate(marker_miles):
        geom_dist = dist_mi * scale
        lat, lon = _interpolate_point(coords_lon_lat, cum_dist, geom_dist)

        fraction = (dist_mi / route_total) if route_total > 0 else 0.0
        eta_seconds = total_duration_seconds * fraction
        eta_dt = departure_dt + timedelta(seconds=eta_seconds)

        if n == 1:
            seg_miles = route_total
        elif idx == 0:
            seg_miles = (marker_miles[1] - marker_miles[0]) / 2.0
        elif idx == n - 1:
            seg_miles = (marker_miles[-1] - marker_miles[-2]) / 2.0
        else:
            seg_miles = (marker_miles[idx + 1] - marker_miles[idx - 1]) / 2.0

        checkpoints.append(
            {
                "index": idx,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "distance_miles": round(dist_mi, 2),
                "segment_miles": round(seg_miles, 2),
                "eta_offset_seconds": int(round(eta_seconds)),
                "eta_iso": eta_dt.isoformat(),
                "is_origin": idx == 0,
                "is_destination": idx == n - 1,
            }
        )

    return checkpoints
