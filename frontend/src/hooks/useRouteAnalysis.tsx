import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  analyzeRoutes as apiAnalyzeRoutes,
  checkBackendHealth,
  deleteAnalysisById,
  fetchAnalyses,
  fetchAnalysisById,
  fetchCurrentWeather,
} from '../services/api';
import type {
  AnalysesListResponse,
  CurrentWeatherResponse,
  HeatmapMetric,
  RouteAnalysisRequest,
  RouteAnalysisResponse,
  RouteOption,
} from '../types/routing';

interface RouteAnalysisContextValue {
  analysis: RouteAnalysisResponse | null;
  selectedRouteId: string | null;
  selectedRoute: RouteOption | null;
  setSelectedRouteId: (id: string) => void;
  forecastHour: number;
  setForecastHour: React.Dispatch<React.SetStateAction<number>>;
  heatmapMetric: HeatmapMetric;
  setHeatmapMetric: (metric: HeatmapMetric) => void;
  isAnalyzing: boolean;
  error: string | null;
  clearError: () => void;
  runAnalysis: (req: RouteAnalysisRequest) => Promise<RouteAnalysisResponse | null>;
  loadSavedAnalysis: (id: number) => Promise<boolean>;
  removeSavedAnalysis: (id: number) => Promise<void>;
  savedAnalyses: AnalysesListResponse | null;
  refreshSavedAnalyses: () => Promise<void>;
  currentWeather: CurrentWeatherResponse | null;
  currentWeatherLabel: string | null;
  backendOnline: boolean | null;
  activeCheckpointIndex: number | null;
  setActiveCheckpointIndex: (idx: number | null) => void;
}

const RouteAnalysisContext = createContext<RouteAnalysisContextValue | undefined>(undefined);

export function RouteAnalysisProvider({ children }: { children: React.ReactNode }) {
  const [analysis, setAnalysis] = useState<RouteAnalysisResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [forecastHour, setForecastHour] = useState<number>(0);
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetric>('risk');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAnalyses, setSavedAnalyses] = useState<AnalysesListResponse | null>(null);
  const [currentWeather, setCurrentWeather] = useState<CurrentWeatherResponse | null>(null);
  const [currentWeatherLabel, setCurrentWeatherLabel] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [activeCheckpointIndex, setActiveCheckpointIndex] = useState<number | null>(null);

  const refreshSavedAnalyses = useCallback(async () => {
    try {
      const data = await fetchAnalyses();
      setSavedAnalyses(data);
    } catch {
      // Non-fatal on initial load if backend is offline
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const ok = await checkBackendHealth();
      if (!active) return;
      setBackendOnline(ok);
      if (ok) {
        await refreshSavedAnalyses();
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshSavedAnalyses]);

  const selectBestRoute = useCallback((result: RouteAnalysisResponse) => {
    const preferred =
      result.recommendation.recommended_route_id ??
      result.recommendation.least_severe_route_id ??
      result.routes[0]?.id ??
      null;
    setSelectedRouteId(preferred);
    setActiveCheckpointIndex(null);
    setForecastHour(0);
  }, []);

  const updateOriginWeather = useCallback(async (lat: number, lon: number, label: string) => {
    try {
      const cw = await fetchCurrentWeather(lat, lon);
      setCurrentWeather(cw);
      setCurrentWeatherLabel(label.split(',')[0].trim());
    } catch {
      // Optional top-bar telemetry
    }
  }, []);

  const runAnalysis = useCallback(
    async (req: RouteAnalysisRequest): Promise<RouteAnalysisResponse | null> => {
      setIsAnalyzing(true);
      setError(null);
      try {
        const result = await apiAnalyzeRoutes(req);
        setAnalysis(result);
        setBackendOnline(true);
        selectBestRoute(result);
        void refreshSavedAnalyses();
        void updateOriginWeather(
          result.request.origin.lat,
          result.request.origin.lon,
          result.request.origin.name,
        );
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to analyze routes.';
        setError(msg);
        return null;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [refreshSavedAnalyses, selectBestRoute, updateOriginWeather],
  );

  const loadSavedAnalysis = useCallback(
    async (id: number): Promise<boolean> => {
      setIsAnalyzing(true);
      setError(null);
      try {
        const result = await fetchAnalysisById(id);
        setAnalysis(result);
        selectBestRoute(result);
        void updateOriginWeather(
          result.request.origin.lat,
          result.request.origin.lon,
          result.request.origin.name,
        );
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load saved analysis.');
        return false;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [selectBestRoute, updateOriginWeather],
  );

  const removeSavedAnalysis = useCallback(
    async (id: number) => {
      await deleteAnalysisById(id);
      if (analysis?.analysis_id === id) {
        setAnalysis(null);
        setSelectedRouteId(null);
      }
      await refreshSavedAnalyses();
    },
    [analysis?.analysis_id, refreshSavedAnalyses],
  );

  const selectedRoute =
    analysis?.routes.find((r) => r.id === selectedRouteId) ?? analysis?.routes[0] ?? null;

  const clearError = useCallback(() => setError(null), []);

  return (
    <RouteAnalysisContext.Provider
      value={{
        analysis,
        selectedRouteId,
        selectedRoute,
        setSelectedRouteId: (id) => {
          setSelectedRouteId(id);
          setActiveCheckpointIndex(null);
        },
        forecastHour,
        setForecastHour,
        heatmapMetric,
        setHeatmapMetric,
        isAnalyzing,
        error,
        clearError,
        runAnalysis,
        loadSavedAnalysis,
        removeSavedAnalysis,
        savedAnalyses,
        refreshSavedAnalyses,
        currentWeather,
        currentWeatherLabel,
        backendOnline,
        activeCheckpointIndex,
        setActiveCheckpointIndex,
      }}
    >
      {children}
    </RouteAnalysisContext.Provider>
  );
}

export function useRouteAnalysis(): RouteAnalysisContextValue {
  const ctx = useContext(RouteAnalysisContext);
  if (!ctx) {
    throw new Error('useRouteAnalysis must be used within a RouteAnalysisProvider');
  }
  return ctx;
}
