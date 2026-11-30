import type { Forecast } from '../types';

export interface HourPoint {
  time: string;
  temp: number;
  feels: number;
  precipProb: number;
  precip: number;
  code: number;
  wind: number;
  windDir: number;
  isDay: boolean;
}

export function currentHourIndex(forecast: Forecast): number {
  const key = forecast.current.time.slice(0, 13);
  const exact = forecast.hourly.time.findIndex((time) => time.slice(0, 13) === key);
  if (exact >= 0) return exact;
  const after = forecast.hourly.time.findIndex((time) => time.slice(0, 13) > key);
  return after >= 0 ? after : 0;
}

export function hourlyPoints(forecast: Forecast, count = 48): HourPoint[] {
  const start = currentHourIndex(forecast);
  const end = Math.min(start + count, forecast.hourly.time.length);
  const points: HourPoint[] = [];

  for (let index = start; index < end; index += 1) {
    const temp = forecast.hourly.temperature_2m[index];
    if (!Number.isFinite(temp)) continue;
    points.push({
      time: forecast.hourly.time[index],
      temp,
      feels: forecast.hourly.apparent_temperature[index] ?? temp,
      precipProb: forecast.hourly.precipitation_probability[index] ?? 0,
      precip: forecast.hourly.precipitation[index] ?? 0,
      code: forecast.hourly.weather_code[index] ?? 0,
      wind: forecast.hourly.wind_speed_10m[index] ?? 0,
      windDir: forecast.hourly.wind_direction_10m[index] ?? 0,
      isDay: forecast.hourly.is_day[index] === 1,
    });
  }

  return points;
}

export function uvNow(forecast: Forecast): number {
  const index = currentHourIndex(forecast);
  return forecast.hourly.uv_index[index] ?? 0;
}

export interface SunPosition {
  progress: number | null;
  sunrise: string;
  sunset: string;
  daylight: number;
  polar: 'day' | 'night' | null;
}

function minutesOfDay(iso: string): number {
  const hours = Number(iso.slice(11, 13));
  const minutes = Number(iso.slice(14, 16));
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return Number.NaN;
  return hours * 60 + minutes;
}

export function sunPosition(forecast: Forecast): SunPosition {
  const sunrise = forecast.daily.sunrise[0] ?? '';
  const sunset = forecast.daily.sunset[0] ?? '';
  const daylight = forecast.daily.daylight_duration[0] ?? 0;

  if (!sunrise || !sunset || daylight >= 86_000) {
    return { progress: null, sunrise, sunset, daylight, polar: 'day' };
  }
  if (daylight <= 60) {
    return { progress: null, sunrise, sunset, daylight, polar: 'night' };
  }

  const start = minutesOfDay(sunrise);
  const end = minutesOfDay(sunset);
  const now = minutesOfDay(forecast.current.time);

  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(now) || end <= start) {
    return { progress: null, sunrise, sunset, daylight, polar: null };
  }

  const progress = Math.min(Math.max((now - start) / (end - start), 0), 1);
  return { progress, sunrise, sunset, daylight, polar: null };
}

export function weekRange(forecast: Forecast): { min: number; max: number } {
  const mins = forecast.daily.temperature_2m_min.filter(Number.isFinite);
  const maxs = forecast.daily.temperature_2m_max.filter(Number.isFinite);
  return {
    min: mins.length ? Math.min(...mins) : 0,
    max: maxs.length ? Math.max(...maxs) : 1,
  };
}

export function formatFetched(fetchedAt: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(fetchedAt));
  } catch {
    return '—';
  }
}

export function daylightText(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return `${hours} ч ${minutes} мин`;
}
