export type RiskLevelKey = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel' | 'unknown';

export type SamplingInterval = 10 | 25 | 50;

export type HeatmapMetric = 'risk' | 'wind' | 'rain' | 'snow';

export interface LocationOption {
  id?: string;
  name: string;
  subtitle?: string;
  display_name?: string;
  lat: number | null;
  lon: number | null;
  country_code?: string;
  source?: string;
}

export interface CheckpointWeather {
  timestamp: string | null;
  wind_speed_mph: number | null;
  rain_in_hr: number | null;
  snow_in_hr: number | null;
  temperature_f: number | null;
  weather_code: number | null;
  condition: string;
  status: 'ok' | 'partial' | 'missing' | 'out_of_horizon';
}

export interface CheckpointRisk {
  wind_risk: RiskLevelKey;
  rain_risk: RiskLevelKey;
  snow_risk: RiskLevelKey;
  base_risk: RiskLevelKey;
  level: RiskLevelKey;
  level_label: string;
  rank: number;
  score: number | null;
  load_rule_applied: string | null;
  primary_hazard: string;
  missing_fields: string[];
  is_partial_data: boolean;
}

export interface Checkpoint {
  index: number;
  lat: number;
  lon: number;
  distance_miles: number;
  segment_miles: number;
  eta_offset_seconds: number;
  eta_iso: string;
  is_origin: boolean;
  is_destination: boolean;
  weather: CheckpointWeather;
  risk: CheckpointRisk;
}

export interface HeatmapForecastEntry {
  h: number;
  ts: string;
  w: number | null;
  r: number | null;
  s: number | null;
  t: number | null;
  level: RiskLevelKey;
  score: number | null;
}

export interface HeatmapPoint {
  lat: number;
  lon: number;
  distance_miles: number;
  series: HeatmapForecastEntry[];
}

export interface RouteStep {
  instruction: string;
  distance_miles: number;
  duration_seconds: number;
  road_name: string;
}

export interface RouteRiskSummary {
  low_miles: number;
  moderate_miles: number;
  high_miles: number;
  severe_miles: number;
  no_travel_miles: number;
  unknown_miles: number;
  avg_risk: number | null;
  overall_status: RiskLevelKey;
  overall_status_label: string;
  has_no_travel: boolean;
  has_missing_data: boolean;
  missing_checkpoints: number;
  max_wind_mph: number | null;
  max_rain_in_hr: number | null;
  max_snow_in_hr: number | null;
}

export interface RouteOption {
  id: string;
  name: string;
  color: string;
  provider: string;
  summary: string;
  distance_miles: number;
  duration_seconds: number;
  eta_iso: string;
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
  steps: RouteStep[];
  checkpoints: Checkpoint[];
  heatmap_points: HeatmapPoint[];
  risk_summary: RouteRiskSummary;
  checkpoint_count: number;
  rank?: number;
  is_recommended?: boolean;
  recommendation_label?: string;
}

export interface RecommendationRankingItem {
  route_id: string;
  name: string;
  rank: number;
  no_travel_miles: number;
  severe_miles: number;
  high_miles: number;
  avg_risk: number | null;
  duration_seconds: number;
  is_recommended: boolean;
}

export interface RouteRecommendation {
  recommended_route_id: string | null;
  least_severe_route_id: string | null;
  is_safe_recommendation: boolean;
  deciding_factor: string;
  reason: string;
  safety_warnings: string[];
  ranking: RecommendationRankingItem[];
}

export interface RouteAnalysisRequest {
  origin: { name: string; lat: number | null; lon: number | null };
  destination: { name: string; lat: number | null; lon: number | null };
  departure_datetime: string;
  load_weight_lbs: number;
  sampling_interval_miles: SamplingInterval;
  save_analysis?: boolean;
}

export interface RouteAnalysisResponse {
  analysis_id: number | null;
  created_at: string;
  request: {
    origin: { name: string; lat: number; lon: number };
    destination: { name: string; lat: number; lon: number };
    departure_datetime: string;
    load_weight_lbs: number;
    sampling_interval_miles: SamplingInterval;
  };
  routes: RouteOption[];
  recommendation: RouteRecommendation;
  bounds: [[number, number], [number, number]] | null;
  meta: {
    routing_providers: string[];
    weather_provider: string;
    geocoding_provider: string;
    heatmap_type: string;
    forecast_horizon_hours: number;
    limitations: string[];
    warnings: string[];
  };
}

export interface SavedAnalysisSummary {
  id: number;
  origin_name: string;
  destination_name: string;
  departure_iso: string;
  load_weight_lbs: number;
  sampling_interval_miles: number;
  route_count: number;
  recommended_route_name: string;
  recommended_distance_miles: number | null;
  recommended_duration_seconds: number | null;
  recommended_avg_risk: number | null;
  recommended_status: RiskLevelKey;
  has_no_travel: boolean;
  created_at: string;
}

export interface AnalysesListResponse {
  results: SavedAnalysisSummary[];
  stats: {
    total_analyses: number;
    safe_analyses: number;
    no_travel_flagged: number;
  };
}

export interface CurrentWeatherResponse {
  temperature_f: number | null;
  wind_speed_mph: number | null;
  rain_in_hr: number | null;
  snow_in_hr: number | null;
  weather_code: number | null;
  condition: string;
  timestamp: string | null;
  provider: string;
}
