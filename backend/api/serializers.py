"""DRF serializers for input validation and clean API contracts."""

from __future__ import annotations

from datetime import datetime, timezone

from rest_framework import serializers


class LocationInputSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    lat = serializers.FloatField(min_value=-90.0, max_value=90.0, required=False, allow_null=True)
    lon = serializers.FloatField(min_value=-180.0, max_value=180.0, required=False, allow_null=True)

    def validate(self, attrs: dict) -> dict:
        lat = attrs.get("lat")
        lon = attrs.get("lon")
        if (lat is None) != (lon is None):
            raise serializers.ValidationError("Both lat and lon must be provided together.")
        return attrs


class RouteAnalyzeRequestSerializer(serializers.Serializer):
    origin = LocationInputSerializer()
    destination = LocationInputSerializer()
    departure_datetime = serializers.CharField(
        help_text="ISO 8601 departure timestamp (with timezone offset or Z)."
    )
    load_weight_lbs = serializers.FloatField(min_value=0.0, max_value=200000.0)
    sampling_interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)
    save_analysis = serializers.BooleanField(default=True, required=False)

    def validate_departure_datetime(self, value: str) -> str:
        raw = value.strip()
        try:
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError as exc:
            raise serializers.ValidationError(
                "Invalid departure_datetime format. Use ISO 8601 (e.g. 2026-12-26T08:00:00Z)."
            ) from exc
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()

    def validate(self, attrs: dict) -> dict:
        o = attrs["origin"]
        d = attrs["destination"]
        if (
            o.get("lat") is not None
            and d.get("lat") is not None
            and abs(o["lat"] - d["lat"]) < 1e-4
            and abs(o["lon"] - d["lon"]) < 1e-4
        ):
            raise serializers.ValidationError(
                "Origin and destination must be different locations."
            )
        if o["name"].strip().lower() == d["name"].strip().lower() and o.get("lat") is None:
            raise serializers.ValidationError(
                "Origin and destination must be different locations."
            )
        return attrs
