"""API validation, mocked end-to-end analyze flow, and persistence tests."""

from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient


def _mock_routes():
    def _route(rid, name, dist, dur, offset_lat):
        return {
            "id": rid,
            "name": name,
            "provider": "osrm",
            "summary": f"Corridor {name}",
            "distance_miles": dist,
            "duration_seconds": dur,
            "geometry": {
                "type": "LineString",
                "coordinates": [[-84.388, 33.749], [-83.5, 33.749 + offset_lat], [-82.55, 33.8]],
            },
            "steps": [{"instruction": "Depart highway", "distance_miles": dist, "duration_seconds": dur, "road_name": "I-20"}],
        }

    return [
        _route("route-1", "Route 1", 100.0, 5400, 0.0),
        _route("route-2", "Route 2", 110.0, 6000, 0.25),
        _route("route-3", "Route 3", 120.0, 6600, -0.25),
    ], ["osrm"], []


class ApiEndpointTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_check(self):
        resp = self.client.get("/api/health/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")

    def test_analyze_validation_rejects_invalid_inputs(self):
        # Invalid sampling interval
        resp = self.client.post(
            "/api/routes/analyze/",
            {
                "origin": {"name": "Atlanta, GA", "lat": 33.749, "lon": -84.388},
                "destination": {"name": "Augusta, GA", "lat": 33.473, "lon": -82.010},
                "departure_datetime": "2026-12-26T08:00:00Z",
                "load_weight_lbs": 42000,
                "sampling_interval_miles": 15,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 400)

        # Identical origin and destination
        resp = self.client.post(
            "/api/routes/analyze/",
            {
                "origin": {"name": "Atlanta, GA", "lat": 33.749, "lon": -84.388},
                "destination": {"name": "Atlanta, GA", "lat": 33.749, "lon": -84.388},
                "departure_datetime": "2026-12-26T08:00:00Z",
                "load_weight_lbs": 30000,
                "sampling_interval_miles": 25,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 400)

        # Negative load weight
        resp = self.client.post(
            "/api/routes/analyze/",
            {
                "origin": {"name": "Atlanta, GA", "lat": 33.749, "lon": -84.388},
                "destination": {"name": "Augusta, GA", "lat": 33.473, "lon": -82.010},
                "departure_datetime": "2026-12-26T08:00:00Z",
                "load_weight_lbs": -500,
                "sampling_interval_miles": 25,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 400)

    @patch("api.services.fetch_weather_for_checkpoints")
    @patch("api.services.fetch_alternative_routes")
    def test_analyze_end_to_end_and_persistence(self, mock_routes, mock_weather):
        mock_routes.return_value = _mock_routes()

        def _fake_weather(checkpoints, slider_start_dt, max_eta_dt):
            snaps = []
            series = []
            for cp in checkpoints:
                # Give Route 1 (lon near 0 offset) severe wind via load rule
                is_windy = abs(cp["lat"] - 33.749) < 0.05 and cp["distance_miles"] > 10 and cp["distance_miles"] < 90
                wind = 40.0 if is_windy else 12.0
                snaps.append(
                    {
                        "timestamp": cp["eta_iso"],
                        "wind_speed_mph": wind,
                        "rain_in_hr": 0.0,
                        "snow_in_hr": 0.0,
                        "temperature_f": 55.0,
                        "weather_code": 2,
                        "condition": "Partly cloudy",
                        "status": "ok",
                    }
                )
                series.append(
                    [
                        {
                            "h": h,
                            "ts": cp["eta_iso"],
                            "w": wind,
                            "r": 0.0,
                            "s": 0.0,
                            "t": 55.0,
                        }
                        for h in range(3)
                    ]
                )
            return snaps, series, []

        mock_weather.side_effect = _fake_weather

        resp = self.client.post(
            "/api/routes/analyze/",
            {
                "origin": {"name": "Atlanta, GA", "lat": 33.749, "lon": -84.388},
                "destination": {"name": "Augusta, GA", "lat": 33.8, "lon": -82.55},
                "departure_datetime": "2026-12-26T08:00:00Z",
                "load_weight_lbs": 45000,  # Triggers Severe at 40 mph wind!
                "sampling_interval_miles": 25,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data["routes"]), 3)
        self.assertIsNotNone(data["analysis_id"])
        # Route 1 has 40 mph wind + 45,000 lb -> Severe -> should NOT win!
        self.assertNotEqual(data["recommendation"]["recommended_route_id"], "route-1")
        self.assertEqual(data["recommendation"]["recommended_route_id"], "route-2")

        # List & retrieve persisted analysis
        list_resp = self.client.get("/api/analyses/")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(list_resp.json()["stats"]["total_analyses"], 1)

        detail_resp = self.client.get(f"/api/analyses/{data['analysis_id']}/")
        self.assertEqual(detail_resp.status_code, 200)
        self.assertEqual(detail_resp.json()["analysis_id"], data["analysis_id"])

        del_resp = self.client.delete(f"/api/analyses/{data['analysis_id']}/")
        self.assertEqual(del_resp.status_code, 204)
