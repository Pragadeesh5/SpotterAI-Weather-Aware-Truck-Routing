"""Tests for geodesic checkpoint generation, ETA calculation, and segment coverage."""

from datetime import datetime, timezone

from django.test import SimpleTestCase

from routing.checkpoints import generate_checkpoints, haversine_miles


class CheckpointGenerationTests(SimpleTestCase):
    def setUp(self):
        # Simple east-west line near latitude 35°N (~100 miles long)
        self.coords = [[-90.0, 35.0], [-89.12, 35.0], [-88.24, 35.0]]
        self.total_miles = haversine_miles(35.0, -90.0, 35.0, -88.24)
        self.departure = datetime(2026, 12, 26, 8, 0, 0, tzinfo=timezone.utc)

    def test_intervals_10_25_50_sum_segment_miles_to_total(self):
        for interval in (10, 25, 50):
            cps = generate_checkpoints(
                coords_lon_lat=self.coords,
                total_distance_miles=self.total_miles,
                total_duration_seconds=7200,
                departure_dt=self.departure,
                interval_miles=interval,
            )
            self.assertTrue(cps[0]["is_origin"])
            self.assertTrue(cps[-1]["is_destination"])
            self.assertEqual(cps[0]["distance_miles"], 0.0)
            self.assertAlmostEqual(cps[-1]["distance_miles"], self.total_miles, delta=0.1)
            seg_sum = sum(cp["segment_miles"] for cp in cps)
            self.assertAlmostEqual(seg_sum, self.total_miles, delta=0.25)

    def test_eta_interpolates_proportionally_with_distance(self):
        cps = generate_checkpoints(
            coords_lon_lat=self.coords,
            total_distance_miles=100.0,
            total_duration_seconds=7200,  # 2 hours
            departure_dt=self.departure,
            interval_miles=25,
        )
        # 0, 25, 50, 75, 100 mi => 0, 1800, 3600, 5400, 7200 s
        self.assertEqual([cp["distance_miles"] for cp in cps], [0.0, 25.0, 50.0, 75.0, 100.0])
        self.assertEqual([cp["eta_offset_seconds"] for cp in cps], [0, 1800, 3600, 5400, 7200])
        self.assertEqual(cps[2]["eta_iso"], "2026-12-26T09:00:00+00:00")
        self.assertEqual(cps[-1]["eta_iso"], "2026-12-26T10:00:00+00:00")

    def test_invalid_interval_raises(self):
        with self.assertRaises(ValueError):
            generate_checkpoints(self.coords, 100.0, 3600, self.departure, interval_miles=15)

    def test_short_geometry_raises(self):
        with self.assertRaises(ValueError):
            generate_checkpoints([[-90.0, 35.0]], 10.0, 600, self.departure, interval_miles=10)
