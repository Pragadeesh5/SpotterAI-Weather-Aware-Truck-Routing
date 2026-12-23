"""Thin DRF API views delegating domain logic to reusable service modules."""

from __future__ import annotations

import logging

from django.db import connection
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from routing.geocoding import GeocodingError, autocomplete_locations
from routing.provider import RoutingError
from weather.provider import WeatherProviderError, fetch_current_weather

from .models import RouteAnalysis
from .serializers import RouteAnalyzeRequestSerializer
from .services import analyze_truck_routes

logger = logging.getLogger(__name__)


class HealthCheckView(APIView):
    def get(self, request: Request) -> Response:
        db_ok = True
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except Exception:
            db_ok = False
        return Response(
            {
                "status": "ok" if db_ok else "degraded",
                "service": "spotter-ai-weather-routing-api",
                "database": "connected" if db_ok else "error",
            },
            status=status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class GeocodeAutocompleteView(APIView):
    def get(self, request: Request) -> Response:
        query = request.query_params.get("q", "").strip()
        if len(query) < 2:
            return Response({"results": []})
        try:
            limit = min(max(int(request.query_params.get("limit", 6)), 1), 10)
        except ValueError:
            limit = 6

        try:
            results = autocomplete_locations(query, limit=limit)
            return Response({"results": results})
        except GeocodingError as exc:
            return Response(
                {"error": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class CurrentWeatherView(APIView):
    def get(self, request: Request) -> Response:
        lat_raw = request.query_params.get("lat")
        lon_raw = request.query_params.get("lon")
        if lat_raw is None or lon_raw is None:
            return Response(
                {"error": "Both 'lat' and 'lon' query parameters are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            lat = float(lat_raw)
            lon = float(lon_raw)
        except ValueError:
            return Response(
                {"error": "Coordinates must be valid numbers."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
            return Response(
                {"error": "Coordinates are out of valid range."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            data = fetch_current_weather(lat, lon)
            return Response(data)
        except (WeatherProviderError, Exception) as exc:
            logger.warning("Current weather lookup failed: %s", exc)
            return Response(
                {"error": "Unable to retrieve live weather right now."},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class RouteAnalyzeView(APIView):
    def post(self, request: Request) -> Response:
        serializer = RouteAnalyzeRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid request parameters.", "details": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            result = analyze_truck_routes(serializer.validated_data)
            return Response(result, status=status.HTTP_200_OK)
        except GeocodingError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except RoutingError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        except WeatherProviderError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        except Exception as exc:
            logger.exception("Unexpected error during route analysis: %s", exc)
            return Response(
                {"error": "An unexpected error occurred while analyzing routes."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class AnalysisListView(APIView):
    def get(self, request: Request) -> Response:
        records = RouteAnalysis.objects.all()[:20]
        items = [
            {
                "id": r.id,
                "origin_name": r.origin_name,
                "destination_name": r.destination_name,
                "departure_iso": r.departure_iso,
                "load_weight_lbs": r.load_weight_lbs,
                "sampling_interval_miles": r.sampling_interval_miles,
                "route_count": r.route_count,
                "recommended_route_name": r.recommended_route_name,
                "recommended_distance_miles": r.recommended_distance_miles,
                "recommended_duration_seconds": r.recommended_duration_seconds,
                "recommended_avg_risk": r.recommended_avg_risk,
                "recommended_status": r.recommended_status,
                "has_no_travel": r.has_no_travel,
                "created_at": r.created_at.isoformat(),
            }
            for r in records
        ]
        total_count = RouteAnalysis.objects.count()
        safe_count = RouteAnalysis.objects.filter(has_no_travel=False).count()
        flagged_count = RouteAnalysis.objects.filter(has_no_travel=True).count()
        return Response(
            {
                "results": items,
                "stats": {
                    "total_analyses": total_count,
                    "safe_analyses": safe_count,
                    "no_travel_flagged": flagged_count,
                },
            }
        )


class AnalysisDetailView(APIView):
    def get(self, request: Request, analysis_id: int) -> Response:
        try:
            record = RouteAnalysis.objects.get(pk=analysis_id)
        except RouteAnalysis.DoesNotExist:
            return Response({"error": "Analysis not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(record.payload)

    def delete(self, request: Request, analysis_id: int) -> Response:
        deleted, _ = RouteAnalysis.objects.filter(pk=analysis_id).delete()
        if not deleted:
            return Response({"error": "Analysis not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)
