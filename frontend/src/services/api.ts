import type {
  AnalysesListResponse,
  CurrentWeatherResponse,
  LocationOption,
  RouteAnalysisRequest,
  RouteAnalysisResponse,
} from '../types/routing';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function buildUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (data?.error) {
      if (data.details && typeof data.details === 'object') {
        const firstKey = Object.keys(data.details)[0];
        const firstVal = data.details[firstKey];
        const detailText = Array.isArray(firstVal) ? String(firstVal[0]) : JSON.stringify(firstVal);
        return `${data.error} (${detailText})`;
      }
      return String(data.error);
    }
    return `Request failed with status ${response.status}`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

export async function autocompleteLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationOption[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const resp = await fetch(buildUrl(`/api/geocode/?q=${encodeURIComponent(q)}&limit=6`), {
    signal,
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }
  const data = await resp.json();
  return Array.isArray(data?.results) ? data.results : [];
}

export async function analyzeRoutes(
  payload: RouteAnalysisRequest,
): Promise<RouteAnalysisResponse> {
  const resp = await fetch(buildUrl('/api/routes/analyze/'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }
  return resp.json();
}

export async function fetchAnalyses(): Promise<AnalysesListResponse> {
  const resp = await fetch(buildUrl('/api/analyses/'));
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }
  return resp.json();
}

export async function fetchAnalysisById(id: number): Promise<RouteAnalysisResponse> {
  const resp = await fetch(buildUrl(`/api/analyses/${id}/`));
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }
  return resp.json();
}

export async function deleteAnalysisById(id: number): Promise<void> {
  const resp = await fetch(buildUrl(`/api/analyses/${id}/`), { method: 'DELETE' });
  if (!resp.ok && resp.status !== 204) {
    throw new Error(await parseErrorMessage(resp));
  }
}

export async function fetchCurrentWeather(
  lat: number,
  lon: number,
): Promise<CurrentWeatherResponse> {
  const resp = await fetch(buildUrl(`/api/weather/current/?lat=${lat}&lon=${lon}`));
  if (!resp.ok) {
    throw new Error(await parseErrorMessage(resp));
  }
  return resp.json();
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const resp = await fetch(buildUrl('/api/health/'));
    return resp.ok;
  } catch {
    return false;
  }
}
