"""Geocoding and autocomplete service using Photon (primary) with Nominatim fallback."""

from __future__ import annotations

import logging
from typing import Any

import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)


class GeocodingError(Exception):
    """Raised when geocoding providers cannot fulfill a request."""


def _format_photon_label(props: dict[str, Any]) -> tuple[str, str]:
    name = (props.get("name") or "").strip()
    city = (props.get("city") or props.get("town") or props.get("village") or "").strip()
    state = (props.get("state") or "").strip()
    country = (props.get("country") or "").strip()

    parts: list[str] = []
    for part in (name, city, state, country):
        if part and part not in parts:
            parts.append(part)

    display_name = ", ".join(parts) if parts else "Unknown location"
    primary = name or city or display_name
    subtitle_parts = [p for p in (city, state, country) if p and p != primary]
    return primary, ", ".join(subtitle_parts)


def autocomplete_locations(query: str, limit: int = 6) -> list[dict[str, Any]]:
    """Return geocoding autocomplete suggestions using Photon with Nominatim fallback."""
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []

    cache_key = f"geocode:ac:{cleaned.lower()}:{limit}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    headers = {"User-Agent": settings.GEOCODING_USER_AGENT}
    timeout = settings.EXTERNAL_API_TIMEOUT_SECONDS
    results: list[dict[str, Any]] = []

    # 1. Primary: Photon (designed for search-as-you-type autocomplete)
    try:
        resp = requests.get(
            f"{settings.PHOTON_BASE_URL}/api/",
            params={"q": cleaned, "limit": limit, "lang": "en"},
            headers=headers,
            timeout=timeout,
        )
        resp.raise_for_status()
        data = resp.json()
        for feat in data.get("features", []):
            coords = feat.get("geometry", {}).get("coordinates")
            props = feat.get("properties", {})
            if not coords or len(coords) < 2:
                continue
            primary, subtitle = _format_photon_label(props)
            display_name = f"{primary}, {subtitle}" if subtitle else primary
            results.append(
                {
                    "id": f"photon:{props.get('osm_type', '')}:{props.get('osm_id', '')}:{coords[0]:.4f}:{coords[1]:.4f}",
                    "name": primary,
                    "subtitle": subtitle,
                    "display_name": display_name,
                    "lat": round(float(coords[1]), 6),
                    "lon": round(float(coords[0]), 6),
                    "country_code": (props.get("countrycode") or "").upper(),
                    "source": "photon",
                }
            )
        if results:
            cache.set(cache_key, results, timeout=3600)
            return results
    except Exception as exc:
        logger.warning("Photon autocomplete failed for %r: %s", cleaned, exc)

    # 2. Fallback: Nominatim
    try:
        resp = requests.get(
            f"{settings.NOMINATIM_BASE_URL}/search",
            params={"q": cleaned, "format": "jsonv2", "limit": limit, "addressdetails": 1},
            headers=headers,
            timeout=timeout,
        )
        resp.raise_for_status()
        data = resp.json()
        for item in data:
            display = item.get("display_name", "")
            parts = [p.strip() for p in display.split(",") if p.strip()]
            primary = item.get("name") or (parts[0] if parts else display)
            subtitle = ", ".join(parts[1:4]) if len(parts) > 1 else ""
            addr = item.get("address", {})
            results.append(
                {
                    "id": f"nominatim:{item.get('place_id', '')}",
                    "name": primary,
                    "subtitle": subtitle,
                    "display_name": f"{primary}, {subtitle}" if subtitle else primary,
                    "lat": round(float(item["lat"]), 6),
                    "lon": round(float(item["lon"]), 6),
                    "country_code": (addr.get("country_code") or "").upper(),
                    "source": "nominatim",
                }
            )
        if results:
            cache.set(cache_key, results, timeout=3600)
        return results
    except Exception as exc:
        logger.error("Nominatim fallback failed for %r: %s", cleaned, exc)
        raise GeocodingError(
            "Unable to reach geocoding services. Please try again in a moment."
        ) from exc


def geocode_address(address: str) -> dict[str, Any]:
    """Resolve a free-form address string to a single lat/lon point."""
    matches = autocomplete_locations(address, limit=1)
    if not matches:
        raise GeocodingError(f"Could not find coordinates for '{address}'.")
    return matches[0]
