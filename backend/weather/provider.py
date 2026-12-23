"""Weather forecast provider backed by Open-Meteo.

Supports batch coordinate queries returning hourly:
  - wind_speed_10m (mph)
  - rain (in/hr)
  - snowfall (in/hr)
  - temperature_2m (°F)
  - weather_code (WMO)

Explicitly preserves missing/out-of-horizon values as None; never invents data.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

# Open-Meteo batch chunk size (keeps URL well below server limits)
MAX_BATCH_SIZE = 50
MAX_FORECAST_DAYS = 16


class WeatherProviderError(Exception):
    """Raised when weather forecast API requests fail critically."""


def _parse_iso_utc(ts: str) -> datetime:
    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _fetch_open_meteo_chunk(
    coords: list[tuple[float, float]],
    forecast_days: int = 7,
) -> list[dict[str, Any]]:
    lats = ",".join(f"{lat:.5f}" for lat, _ in coords)
    lons = ",".join(f"{lon:.5f}" for _, lon in coords)
    params = {
        "latitude": lats,
        "longitude": lons,
        "hourly": "wind_speed_10m,rain,snowfall,temperature_2m,weather_code",
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "UTC",
        "forecast_days": min(max(forecast_days, 3), MAX_FORECAST_DAYS),
    }
    resp = requests.get(
        settings.OPEN_METEO_BASE_URL,
        params=params,
        headers={"User-Agent": settings.GEOCODING_USER_AGENT},
        timeout=settings.EXTERNAL_API_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    payload = resp.json()
    # Open-Meteo returns a dict for 1 coordinate, a list for multiple coordinates.
    if isinstance(payload, dict):
        return [payload]
    if isinstance(payload, list):
        return payload
    raise WeatherProviderError("Unexpected Open-Meteo response structure.")


def _safe_float(values: list[Any], idx: int) -> float | None:
    if idx < 0 or idx >= len(values):
        return None
    val = values[idx]
    if val is None:
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _safe_int(values: list[Any], idx: int) -> int | None:
    if idx < 0 or idx >= len(values):
        return None
    val = values[idx]
    if val is None:
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        return None


def describe_wmo_code(code: int | None) -> str:
    if code is None:
        return "Unavailable"
    mapping = {
        0: "Clear sky",
        1: "Mainly clear",
        2: "Partly cloudy",
        3: "Overcast",
        45: "Fog",
        48: "Rime fog",
        51: "Light drizzle",
        53: "Moderate drizzle",
        55: "Dense drizzle",
        56: "Freezing drizzle",
        57: "Heavy freezing drizzle",
        61: "Light rain",
        63: "Moderate rain",
        65: "Heavy rain",
        66: "Light freezing rain",
        67: "Heavy freezing rain",
        71: "Light snow",
        73: "Moderate snow",
        75: "Heavy snow",
        77: "Snow grains",
        80: "Rain showers",
        81: "Moderate rain showers",
        82: "Violent rain showers",
        85: "Snow showers",
        86: "Heavy snow showers",
        95: "Thunderstorm",
        96: "Thunderstorm with hail",
        99: "Severe thunderstorm",
    }
    return mapping.get(code, f"Weather code {code}")


def _extract_snapshot_for_time(
    hourly: dict[str, Any],
    parsed_times: list[datetime],
    target_dt: datetime,
) -> dict[str, Any]:
    """Find the closest hourly forecast bucket (within 90 minutes) to target_dt."""
    if not parsed_times:
        return {
            "timestamp": None,
            "wind_speed_mph": None,
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temperature_f": None,
            "weather_code": None,
            "condition": "Unavailable",
            "status": "missing",
        }

    target_utc = target_dt.astimezone(timezone.utc)
    best_idx = min(
        range(len(parsed_times)),
        key=lambda i: abs((parsed_times[i] - target_utc).total_seconds()),
    )
    diff_minutes = abs((parsed_times[best_idx] - target_utc).total_seconds()) / 60.0

    # Never pretend a forecast far outside the returned window represents the ETA.
    if diff_minutes > 90.0:
        return {
            "timestamp": None,
            "wind_speed_mph": None,
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temperature_f": None,
            "weather_code": None,
            "condition": "Outside forecast horizon",
            "status": "out_of_horizon",
        }

    winds = hourly.get("wind_speed_10m", [])
    rains = hourly.get("rain", [])
    snows = hourly.get("snowfall", [])
    temps = hourly.get("temperature_2m", [])
    codes = hourly.get("weather_code", [])

    wind = _safe_float(winds, best_idx)
    rain = _safe_float(rains, best_idx)
    snow = _safe_float(snows, best_idx)
    temp = _safe_float(temps, best_idx)
    code = _safe_int(codes, best_idx)

    if wind is None and rain is None and snow is None:
        status = "missing"
    elif wind is None or rain is None or snow is None:
        status = "partial"
    else:
        status = "ok"

    return {
        "timestamp": parsed_times[best_idx].isoformat(),
        "wind_speed_mph": round(wind, 1) if wind is not None else None,
        "rain_in_hr": round(rain, 3) if rain is not None else None,
        "snow_in_hr": round(snow, 3) if snow is not None else None,
        "temperature_f": round(temp, 1) if temp is not None else None,
        "weather_code": code,
        "condition": describe_wmo_code(code),
        "status": status,
    }


def _extract_forecast_window(
    hourly: dict[str, Any],
    parsed_times: list[datetime],
    start_dt: datetime,
    hours: int = 48,
) -> list[dict[str, Any]]:
    """Extract hourly snapshots from hour 0..hours relative to start_dt for the 0-48h slider."""
    if not parsed_times:
        return []
    start_utc = start_dt.astimezone(timezone.utc)
    # Locate the index closest to start_utc (hour 0 of slider)
    start_idx = min(
        range(len(parsed_times)),
        key=lambda i: abs((parsed_times[i] - start_utc).total_seconds()),
    )
    if abs((parsed_times[start_idx] - start_utc).total_seconds()) > 5400:
        return []

    winds = hourly.get("wind_speed_10m", [])
    rains = hourly.get("rain", [])
    snows = hourly.get("snowfall", [])
    temps = hourly.get("temperature_2m", [])

    series: list[dict[str, Any]] = []
    end_idx = min(len(parsed_times), start_idx + hours + 1)
    for offset, idx in enumerate(range(start_idx, end_idx)):
        w = _safe_float(winds, idx)
        r = _safe_float(rains, idx)
        s = _safe_float(snows, idx)
        t = _safe_float(temps, idx)
        series.append(
            {
                "h": offset,
                "ts": parsed_times[idx].isoformat(),
                "w": round(w, 1) if w is not None else None,
                "r": round(r, 3) if r is not None else None,
                "s": round(s, 3) if s is not None else None,
                "t": round(t, 1) if t is not None else None,
            }
        )
    return series


def fetch_weather_for_checkpoints(
    checkpoints: list[dict[str, Any]],
    slider_start_dt: datetime,
    max_eta_dt: datetime,
) -> tuple[list[dict[str, Any]], list[list[dict[str, Any]]], list[str]]:
    """Fetch ETA weather snapshot + 0-48h series for every checkpoint.

    Returns (eta_snapshots, forecast_48h_per_checkpoint, warnings).
    """
    if not checkpoints:
        return [], [], []

    now_utc = datetime.now(timezone.utc)
    days_ahead = max(
        3,
        int(((max(slider_start_dt, max_eta_dt) - now_utc).total_seconds() / 86400.0) + 3),
    )
    warnings: list[str] = []
    if days_ahead > MAX_FORECAST_DAYS:
        warnings.append(
            f"Requested departure/arrival extends beyond Open-Meteo's {MAX_FORECAST_DAYS}-day forecast horizon. "
            "Out-of-range checkpoints are explicitly marked unavailable."
        )

    coords = [(float(cp["lat"]), float(cp["lon"])) for cp in checkpoints]
    raw_items: list[dict[str, Any] | None] = []

    for start in range(0, len(coords), MAX_BATCH_SIZE):
        chunk = coords[start : start + MAX_BATCH_SIZE]
        try:
            chunk_results = _fetch_open_meteo_chunk(chunk, forecast_days=days_ahead)
            if len(chunk_results) != len(chunk):
                logger.warning(
                    "Open-Meteo returned %d items for %d coords", len(chunk_results), len(chunk)
                )
            for i in range(len(chunk)):
                raw_items.append(chunk_results[i] if i < len(chunk_results) else None)
        except Exception as exc:
            logger.error("Open-Meteo batch request failed (offset %d): %s", start, exc)
            warnings.append(
                f"Weather API request failed for checkpoint batch starting at index {start}: {exc}"
            )
            raw_items.extend([None] * len(chunk))

    eta_snapshots: list[dict[str, Any]] = []
    slider_series: list[list[dict[str, Any]]] = []

    for cp, raw in zip(checkpoints, raw_items):
        if not raw or "hourly" not in raw:
            eta_snapshots.append(
                {
                    "timestamp": None,
                    "wind_speed_mph": None,
                    "rain_in_hr": None,
                    "snow_in_hr": None,
                    "temperature_f": None,
                    "weather_code": None,
                    "condition": "Unavailable",
                    "status": "missing",
                }
            )
            slider_series.append([])
            continue

        hourly = raw["hourly"]
        parsed_times = [_parse_iso_utc(ts) for ts in hourly.get("time", [])]
        eta_dt = _parse_iso_utc(cp["eta_iso"])
        eta_snapshots.append(_extract_snapshot_for_time(hourly, parsed_times, eta_dt))
        slider_series.append(_extract_forecast_window(hourly, parsed_times, slider_start_dt, hours=48))

    return eta_snapshots, slider_series, warnings


def fetch_current_weather(lat: float, lon: float) -> dict[str, Any]:
    """Fetch live current weather conditions for a single coordinate (top bar indicator)."""
    params = {
        "latitude": f"{lat:.5f}",
        "longitude": f"{lon:.5f}",
        "current": "temperature_2m,wind_speed_10m,rain,snowfall,weather_code",
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "UTC",
    }
    resp = requests.get(
        settings.OPEN_METEO_BASE_URL,
        params=params,
        headers={"User-Agent": settings.GEOCODING_USER_AGENT},
        timeout=settings.EXTERNAL_API_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    data = resp.json()
    current = data.get("current", {})
    code = current.get("weather_code")
    return {
        "temperature_f": current.get("temperature_2m"),
        "wind_speed_mph": current.get("wind_speed_10m"),
        "rain_in_hr": current.get("rain"),
        "snow_in_hr": current.get("snowfall"),
        "weather_code": code,
        "condition": describe_wmo_code(int(code)) if code is not None else "Unavailable",
        "timestamp": current.get("time"),
        "provider": "open-meteo",
    }
