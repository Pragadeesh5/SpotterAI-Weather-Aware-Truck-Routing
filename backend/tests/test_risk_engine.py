"""Comprehensive tests for weather thresholds, load rules, and missing data handling."""

from django.test import SimpleTestCase

from risk_engine.classifier import (
    RiskLevel,
    classify_checkpoint_risk,
    classify_rain,
    classify_snow,
    classify_wind,
    summarize_route_risk,
)


class WindThresholdTests(SimpleTestCase):
    def test_wind_thresholds_and_boundaries(self):
        self.assertEqual(classify_wind(0), RiskLevel.LOW)
        self.assertEqual(classify_wind(24.9), RiskLevel.LOW)
        self.assertEqual(classify_wind(25.0), RiskLevel.MODERATE)
        self.assertEqual(classify_wind(34.0), RiskLevel.MODERATE)
        self.assertEqual(classify_wind(34.9), RiskLevel.MODERATE)
        self.assertEqual(classify_wind(35.0), RiskLevel.HIGH)
        self.assertEqual(classify_wind(44.0), RiskLevel.HIGH)
        self.assertEqual(classify_wind(44.9), RiskLevel.HIGH)
        self.assertEqual(classify_wind(45.0), RiskLevel.SEVERE)
        self.assertEqual(classify_wind(54.0), RiskLevel.SEVERE)
        self.assertEqual(classify_wind(54.9), RiskLevel.SEVERE)
        self.assertEqual(classify_wind(55.0), RiskLevel.NO_TRAVEL)
        self.assertEqual(classify_wind(80.0), RiskLevel.NO_TRAVEL)
        self.assertEqual(classify_wind(None), RiskLevel.UNKNOWN)


class RainThresholdTests(SimpleTestCase):
    def test_rain_thresholds_and_boundaries(self):
        self.assertEqual(classify_rain(0.0), RiskLevel.LOW)
        self.assertEqual(classify_rain(0.099), RiskLevel.LOW)
        self.assertEqual(classify_rain(0.10), RiskLevel.MODERATE)
        self.assertEqual(classify_rain(0.249), RiskLevel.MODERATE)
        self.assertEqual(classify_rain(0.25), RiskLevel.HIGH)
        self.assertEqual(classify_rain(0.499), RiskLevel.HIGH)
        self.assertEqual(classify_rain(0.50), RiskLevel.SEVERE)
        self.assertEqual(classify_rain(1.00), RiskLevel.SEVERE)
        self.assertEqual(classify_rain(1.001), RiskLevel.NO_TRAVEL)
        self.assertEqual(classify_rain(2.5), RiskLevel.NO_TRAVEL)
        self.assertEqual(classify_rain(None), RiskLevel.UNKNOWN)


class SnowThresholdTests(SimpleTestCase):
    def test_snow_thresholds_and_boundaries(self):
        self.assertEqual(classify_snow(0.0), RiskLevel.LOW)
        self.assertEqual(classify_snow(0.49), RiskLevel.LOW)
        self.assertEqual(classify_snow(0.5), RiskLevel.MODERATE)
        self.assertEqual(classify_snow(0.99), RiskLevel.MODERATE)
        self.assertEqual(classify_snow(1.0), RiskLevel.HIGH)
        self.assertEqual(classify_snow(1.99), RiskLevel.HIGH)
        self.assertEqual(classify_snow(2.0), RiskLevel.SEVERE)
        self.assertEqual(classify_snow(3.0), RiskLevel.SEVERE)
        self.assertEqual(classify_snow(3.01), RiskLevel.NO_TRAVEL)
        self.assertEqual(classify_snow(5.0), RiskLevel.NO_TRAVEL)
        self.assertEqual(classify_snow(None), RiskLevel.UNKNOWN)


class LoadRuleTests(SimpleTestCase):
    def test_wind_55_no_travel_for_any_load(self):
        for load in (0, 10000, 30000, 45000, 80000):
            res = classify_checkpoint_risk(wind_mph=55.0, rain_in_hr=0.0, snow_in_hr=0.0, load_lbs=load)
            self.assertEqual(res.level, "no_travel")
            self.assertIsNotNone(res.load_rule_applied)

    def test_wind_45_to_54_load_over_30000_escalates_to_no_travel(self):
        # At exactly 30,000 lb -> stays Severe
        at_limit = classify_checkpoint_risk(wind_mph=45.0, rain_in_hr=0.0, snow_in_hr=0.0, load_lbs=30000)
        self.assertEqual(at_limit.level, "severe")
        self.assertIsNone(at_limit.load_rule_applied)

        # At 30,001 lb -> escalates to No Travel
        over_limit = classify_checkpoint_risk(wind_mph=45.0, rain_in_hr=0.0, snow_in_hr=0.0, load_lbs=30001)
        self.assertEqual(over_limit.level, "no_travel")
        self.assertIn("30,000", over_limit.load_rule_applied or "")

        # Upper edge 54.9 mph with 35,000 lb -> No Travel
        upper = classify_checkpoint_risk(wind_mph=54.9, rain_in_hr=0.0, snow_in_hr=0.0, load_lbs=35000)
        self.assertEqual(upper.level, "no_travel")

    def test_wind_35_to_44_load_over_40000_escalates_to_severe(self):
        # At exactly 40,000 lb -> stays High
        at_limit = classify_checkpoint_risk(wind_mph=40.0, rain_in_hr=0.0, snow_in_hr=0.0, load_lbs=40000)
        self.assertEqual(at_limit.level, "high")
        self.assertIsNone(at_limit.load_rule_applied)

        # At 40,001 lb -> escalates to Severe
        over_limit = classify_checkpoint_risk(wind_mph=35.0, rain_in_hr=0.0, snow_in_hr=0.0, load_lbs=40001)
        self.assertEqual(over_limit.level, "severe")
        self.assertIn("40,000", over_limit.load_rule_applied or "")

    def test_load_rule_never_downgrades_worse_precipitation(self):
        # Heavy rain >1.00 is No Travel even if wind is 38 mph + 45k lb
        res = classify_checkpoint_risk(wind_mph=38.0, rain_in_hr=1.25, snow_in_hr=0.0, load_lbs=45000)
        self.assertEqual(res.level, "no_travel")

    def test_combined_highest_weather_risk(self):
        res = classify_checkpoint_risk(wind_mph=20.0, rain_in_hr=0.30, snow_in_hr=0.2, load_lbs=25000)
        self.assertEqual(res.level, "high")
        self.assertEqual(res.primary_hazard, "rain")

    def test_missing_weather_is_never_fabricated(self):
        all_missing = classify_checkpoint_risk(None, None, None, load_lbs=40000)
        self.assertEqual(all_missing.level, "unknown")
        self.assertIsNone(all_missing.score)
        self.assertEqual(len(all_missing.missing_fields), 3)

        partial = classify_checkpoint_risk(30.0, None, 0.0, load_lbs=20000)
        self.assertEqual(partial.level, "moderate")
        self.assertTrue(partial.is_partial_data)
        self.assertEqual(partial.missing_fields, ["rain_in_hr"])

    def test_route_risk_summary_uses_segment_miles(self):
        cps = [
            {"segment_miles": 10.0, "weather": {"wind_speed_mph": 10.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
             "risk": classify_checkpoint_risk(10.0, 0.0, 0.0, 20000).to_dict()},
            {"segment_miles": 40.0, "weather": {"wind_speed_mph": 40.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
             "risk": classify_checkpoint_risk(40.0, 0.0, 0.0, 20000).to_dict()},
            {"segment_miles": 50.0, "weather": {"wind_speed_mph": 50.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
             "risk": classify_checkpoint_risk(50.0, 0.0, 0.0, 20000).to_dict()},
        ]
        summary = summarize_route_risk(cps)
        self.assertAlmostEqual(summary["low_miles"], 10.0)
        self.assertAlmostEqual(summary["high_miles"], 40.0)
        self.assertAlmostEqual(summary["severe_miles"], 50.0)
        # Weighted avg = (0*10 + 50*40 + 75*50) / 100 = 57.5
        self.assertAlmostEqual(summary["avg_risk"], 57.5)
        self.assertEqual(summary["overall_status"], "severe")
