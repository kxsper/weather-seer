import type { Forecast, GeoResult, GridData, RadarData, SelectedPlace } from './types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('Нет связи с сервером. Проверьте интернет.');
  }

  if (!response.ok) {
    let message = `Ошибка ${response.status}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

export function getForecast(lat: number, lon: number, signal?: AbortSignal): Promise<Forecast> {
  const params = new URLSearchParams({ lat: lat.toFixed(3), lon: lon.toFixed(3) });
  return request<Forecast>(`/api/forecast?${params}`, signal);
}

export function getGrid(signal?: AbortSignal): Promise<GridData> {
  return request<GridData>('/api/grid', signal);
}

export function getRadar(signal?: AbortSignal): Promise<RadarData> {
  return request<RadarData>('/api/radar', signal);
}

export function searchPlaces(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const params = new URLSearchParams({ q: query, lang: 'ru' });
  return request<{ results: GeoResult[] }>(`/api/geocode?${params}`, signal).then(
    (data) => data.results ?? [],
  );
}

export function getPlace(lat: number, lon: number, signal?: AbortSignal): Promise<SelectedPlace> {
  const params = new URLSearchParams({ lat: lat.toFixed(3), lon: lon.toFixed(3) });
  return request<SelectedPlace>(`/api/place?${params}`, signal);
}
