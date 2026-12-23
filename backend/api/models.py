from django.db import models


class RouteAnalysis(models.Model):
    """Persisted record of a completed weather-aware route analysis."""

    origin_name = models.CharField(max_length=255)
    origin_lat = models.FloatField()
    origin_lon = models.FloatField()
    destination_name = models.CharField(max_length=255)
    destination_lat = models.FloatField()
    destination_lon = models.FloatField()
    departure_iso = models.CharField(max_length=64)
    load_weight_lbs = models.FloatField()
    sampling_interval_miles = models.IntegerField()

    route_count = models.IntegerField(default=0)
    recommended_route_name = models.CharField(max_length=64, blank=True, default="")
    recommended_distance_miles = models.FloatField(null=True, blank=True)
    recommended_duration_seconds = models.IntegerField(null=True, blank=True)
    recommended_avg_risk = models.FloatField(null=True, blank=True)
    recommended_status = models.CharField(max_length=32, default="unknown")
    has_no_travel = models.BooleanField(default=False)

    payload = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.origin_name} -> {self.destination_name} ({self.created_at:%Y-%m-%d %H:%M})"
