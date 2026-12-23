"""Tests for deterministic lexicographical route recommendation priority."""

from django.test import SimpleTestCase

from recommendations.ranker import recommend_routes


def _make_route(
    route_id: str,
    name: str,
    *,
    no_travel: float = 0.0,
    severe: float = 0.0,
    high: float = 0.0,
    avg_risk: float = 0.0,
    duration_seconds: int = 3600,
    missing_checkpoints: int = 0,
):
    return {
        "id": route_id,
        "name": name,
        "duration_seconds": duration_seconds,
        "risk_summary": {
            "no_travel_miles": no_travel,
            "severe_miles": severe,
            "high_miles": high,
            "avg_risk": avg_risk,
            "has_no_travel": no_travel > 0,
            "has_missing_data": missing_checkpoints > 0,
            "missing_checkpoints": missing_checkpoints,
        },
    }


class RecommendationPriorityTests(SimpleTestCase):
    def test_priority_1_fewest_severe_miles(self):
        r1 = _make_route("r1", "Route 1", severe=25.0, high=0.0, avg_risk=10.0, duration_seconds=1000)
        r2 = _make_route("r2", "Route 2", severe=10.0, high=80.0, avg_risk=40.0, duration_seconds=9000)
        rec = recommend_routes([r1, r2])
        self.assertEqual(rec["recommended_route_id"], "r2")
        self.assertEqual(rec["deciding_factor"], "fewest_severe_miles")

    def test_priority_2_fewest_high_miles(self):
        r1 = _make_route("r1", "Route 1", severe=10.0, high=40.0, avg_risk=20.0, duration_seconds=1000)
        r2 = _make_route("r2", "Route 2", severe=10.0, high=15.0, avg_risk=35.0, duration_seconds=5000)
        rec = recommend_routes([r1, r2])
        self.assertEqual(rec["recommended_route_id"], "r2")
        self.assertEqual(rec["deciding_factor"], "fewest_high_miles")

    def test_priority_3_lowest_avg_risk(self):
        r1 = _make_route("r1", "Route 1", severe=0.0, high=0.0, avg_risk=22.5, duration_seconds=1000)
        r2 = _make_route("r2", "Route 2", severe=0.0, high=0.0, avg_risk=12.0, duration_seconds=8000)
        rec = recommend_routes([r1, r2])
        self.assertEqual(rec["recommended_route_id"], "r2")
        self.assertEqual(rec["deciding_factor"], "lowest_avg_risk")

    def test_priority_4_shortest_travel_time(self):
        r1 = _make_route("r1", "Route 1", severe=0.0, high=0.0, avg_risk=10.0, duration_seconds=7200)
        r2 = _make_route("r2", "Route 2", severe=0.0, high=0.0, avg_risk=10.0, duration_seconds=5400)
        rec = recommend_routes([r1, r2])
        self.assertEqual(rec["recommended_route_id"], "r2")
        self.assertEqual(rec["deciding_factor"], "shortest_travel_time")

    def test_no_travel_route_never_recommended_over_travelable_route(self):
        r1 = _make_route("r1", "Route 1", no_travel=10.0, severe=0.0, high=0.0, avg_risk=10.0, duration_seconds=1000)
        r2 = _make_route("r2", "Route 2", no_travel=0.0, severe=50.0, high=20.0, avg_risk=55.0, duration_seconds=9000)
        rec = recommend_routes([r1, r2])
        self.assertEqual(rec["recommended_route_id"], "r2")
        self.assertTrue(rec["is_safe_recommendation"])
        self.assertEqual(rec["deciding_factor"], "avoids_no_travel")
        self.assertTrue(any("No Travel" in w for w in rec["safety_warnings"]))

    def test_all_routes_no_travel_disables_safe_recommendation(self):
        r1 = _make_route("r1", "Route 1", no_travel=50.0, severe=10.0, avg_risk=70.0)
        r2 = _make_route("r2", "Route 2", no_travel=15.0, severe=20.0, avg_risk=45.0)
        rec = recommend_routes([r1, r2])
        self.assertIsNone(rec["recommended_route_id"])
        self.assertEqual(rec["least_severe_route_id"], "r2")
        self.assertFalse(rec["is_safe_recommendation"])
        self.assertTrue(any("CRITICAL" in w for w in rec["safety_warnings"]))

    def test_missing_weather_adds_warning(self):
        r1 = _make_route("r1", "Route 1", missing_checkpoints=2)
        rec = recommend_routes([r1])
        self.assertTrue(any("incomplete weather" in w for w in rec["safety_warnings"]))
