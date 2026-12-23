from django.urls import path

from .views import (
    AnalysisDetailView,
    AnalysisListView,
    CurrentWeatherView,
    GeocodeAutocompleteView,
    HealthCheckView,
    RouteAnalyzeView,
)

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("geocode/", GeocodeAutocompleteView.as_view(), name="geocode-autocomplete"),
    path("weather/current/", CurrentWeatherView.as_view(), name="current-weather"),
    path("routes/analyze/", RouteAnalyzeView.as_view(), name="routes-analyze"),
    path("analyses/", AnalysisListView.as_view(), name="analysis-list"),
    path("analyses/<int:analysis_id>/", AnalysisDetailView.as_view(), name="analysis-detail"),
]
