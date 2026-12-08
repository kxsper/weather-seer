import type { FeatureCollection, LineString, Point } from 'geojson';
import type { GridData } from '../types';

export const MERCATOR_MAX = 85.05112878;

export const OVERLAY_COORDINATES: [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
] = [
  [-180, MERCATOR_MAX],
  [180, MERCATOR_MAX],
  [180, -MERCATOR_MAX],
  [-180, -MERCATOR_MAX],
];

const RAD = Math.PI / 180;

type GridShape = Pick<GridData, 'lat0' | 'lon0' | 'latStep' | 'lonStep' | 'nlat' | 'nlon'>;

function sanitize(values: Array<number | null>, nlat: number, nlon: number): Float32Array {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i];
    out[i] = Number.isFinite(value) ? (value as number) : Number.NaN;
  }

  for (let pass = 0; pass < 2; pass += 1) {
    for (let row = 0; row < nlat; row += 1) {
      for (let col = 0; col < nlon; col += 1) {
        const index = row * nlon + col;
        if (!Number.isNaN(out[index])) continue;

        const left = row * nlon + ((col - 1 + nlon) % nlon);
        const right = row * nlon + ((col + 1) % nlon);
        const up = Math.min(row + 1, nlat - 1) * nlon + col;
        const down = Math.max(row - 1, 0) * nlon + col;

        let sum = 0;
        let count = 0;
        for (const neighbor of [left, right, up, down]) {
          if (!Number.isNaN(out[neighbor])) {
            sum += out[neighbor];
            count += 1;
          }
        }
        if (count > 0) out[index] = sum / count;
      }
    }
  }

  for (let i = 0; i < out.length; i += 1) {
    if (Number.isNaN(out[i])) out[i] = 0;
  }

  return out;
}

function sample(grid: GridShape, values: Float32Array, lat: number, lon: number): number {
  const y = Math.min(Math.max((lat - grid.lat0) / grid.latStep, 0), grid.nlat - 1);
  let x = ((lon - grid.lon0) / grid.lonStep) % grid.nlon;
  if (x < 0) x += grid.nlon;

  const x0 = Math.floor(x);
  const x1 = (x0 + 1) % grid.nlon;
  const y0 = Math.floor(y);
  const y1 = Math.min(y0 + 1, grid.nlat - 1);
  const fx = x - x0;
  const fy = y - y0;

  const v00 = values[y0 * grid.nlon + x0];
  const v10 = values[y0 * grid.nlon + x1];
  const v01 = values[y1 * grid.nlon + x0];
  const v11 = values[y1 * grid.nlon + x1];

  const top = v00 + (v10 - v00) * fx;
  const bottom = v01 + (v11 - v01) * fx;
  return top + (bottom - top) * fy;
}

function latFromMercatorRow(row: number, size: number): number {
  const worldY = (row + 0.5) / size;
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * worldY))) / RAD;
}

/* ------------------------------------------------------------------ */
/*  Палитра температуры                                                */
/* ------------------------------------------------------------------ */

const TEMP_STOPS: Array<[number, [number, number, number, number]]> = [
  [-50, [49, 27, 105, 190]],
  [-35, [67, 56, 202, 200]],
  [-25, [37, 99, 235, 210]],
  [-15, [14, 165, 233, 215]],
  [-5, [45, 212, 191, 215]],
  [3, [132, 204, 22, 215]],
  [10, [250, 204, 21, 215]],
  [17, [251, 146, 60, 220]],
  [24, [239, 68, 68, 225]],
  [32, [190, 24, 60, 230]],
  [42, [126, 34, 206, 235]],
  [52, [88, 28, 135, 240]],
];

const LUT_SIZE = 512;
const LUT_MIN = -55;
const LUT_MAX = 55;
const TEMP_LUT = buildLut();

function buildLut(): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(LUT_SIZE * 4);
  for (let i = 0; i < LUT_SIZE; i += 1) {
    const value = LUT_MIN + ((LUT_MAX - LUT_MIN) * i) / (LUT_SIZE - 1);
    let from = TEMP_STOPS[0];
    let to = TEMP_STOPS[TEMP_STOPS.length - 1];
    for (let s = 0; s < TEMP_STOPS.length - 1; s += 1) {
      if (value >= TEMP_STOPS[s][0] && value <= TEMP_STOPS[s + 1][0]) {
        from = TEMP_STOPS[s];
        to = TEMP_STOPS[s + 1];
        break;
      }
    }
    const span = to[0] - from[0] || 1;
    const k = Math.min(Math.max((value - from[0]) / span, 0), 1);
    for (let c = 0; c < 4; c += 1) {
      lut[i * 4 + c] = Math.round(from[1][c] + (to[1][c] - from[1][c]) * k);
    }
  }
  return lut;
}

function tempColor(value: number): [number, number, number, number] {
  const clamped = Math.min(Math.max(value, LUT_MIN), LUT_MAX);
  const index = Math.round(((clamped - LUT_MIN) / (LUT_MAX - LUT_MIN)) * (LUT_SIZE - 1));
  const offset = index * 4;
  return [TEMP_LUT[offset], TEMP_LUT[offset + 1], TEMP_LUT[offset + 2], TEMP_LUT[offset + 3]];
}

/* ------------------------------------------------------------------ */
/*  Растровые оверлеи                                                  */
/* ------------------------------------------------------------------ */

/** Тепловая карта температуры в проекции Меркатора (для image-source). */
export function renderTemperatureOverlay(grid: GridData, size = 1024): HTMLCanvasElement {
  const values = sanitize(grid.values.t, grid.nlat, grid.nlon);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return canvas;

  const image = context.createImageData(size, size);
  const data = image.data;

  for (let row = 0; row < size; row += 1) {
    const lat = latFromMercatorRow(row, size);
    for (let col = 0; col < size; col += 1) {
      const lon = ((col + 0.5) / size) * 360 - 180;
      const temperature = sample(grid, values, lat, lon);
      const [r, g, b, a] = tempColor(temperature);
      const offset = (row * size + col) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = a;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

/** Полупрозрачный слой облачности. */
export function renderCloudOverlay(grid: GridData, size = 768): HTMLCanvasElement {
  const values = sanitize(grid.values.c, grid.nlat, grid.nlon);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return canvas;

  const image = context.createImageData(size, size);
  const data = image.data;

  for (let row = 0; row < size; row += 1) {
    const lat = latFromMercatorRow(row, size);
    for (let col = 0; col < size; col += 1) {
      const lon = ((col + 0.5) / size) * 360 - 180;
      const cloud = Math.min(Math.max(sample(grid, values, lat, lon), 0), 100) / 100;
      const offset = (row * size + col) * 4;
      // Немного «вытягиваем» плотную облачность, чтобы рисунок был выразительнее.
      const alpha = Math.pow(cloud, 1.35) * 0.74;
      data[offset] = 226;
      data[offset + 1] = 236;
      data[offset + 2] = 255;
      data[offset + 3] = Math.round(alpha * 255);
    }
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

/* ------------------------------------------------------------------ */
/*  Ветер                                                              */
/* ------------------------------------------------------------------ */

export interface WindFlowProperties {
  speed: number;
}

export type WindFlowCollection = FeatureCollection<LineString, WindFlowProperties>;

function sampleWindAt(
  lat0: number,
  lon0: number,
  latStep: number,
  lonStep: number,
  nlat: number,
  nlon: number,
  speedValues: Float32Array,
  dirValues: Float32Array,
  lat: number,
  lon: number,
): { speed: number; dir: number } | null {
  const y = (lat - lat0) / latStep;
  let x = (lon - lon0) / lonStep;
  // wrap x
  x = ((x % nlon) + nlon) % nlon;
  if (y < 0 || y > nlat - 1) return null;

  const x0 = Math.floor(x);
  const x1 = (x0 + 1) % nlon;
  const y0 = Math.floor(y);
  const y1 = Math.min(y0 + 1, nlat - 1);
  const fx = x - x0;
  const fy = y - y0;

  const idx = (rr: number, cc: number) => rr * nlon + cc;
  const s00 = speedValues[idx(y0, x0)];
  const s10 = speedValues[idx(y0, x1)];
  const s01 = speedValues[idx(y1, x0)];
  const s11 = speedValues[idx(y1, x1)];
  const speed = (s00 * (1 - fx) + s10 * fx) * (1 - fy) + (s01 * (1 - fx) + s11 * fx) * fy;
  if (!Number.isFinite(speed) || speed < 0.5) return null;

  // interpolate direction via sin/cos to avoid wrap issues
  const dirs = [dirValues[idx(y0, x0)], dirValues[idx(y0, x1)], dirValues[idx(y1, x0)], dirValues[idx(y1, x1)]];
  const weights = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
  let sinSum = 0;
  let cosSum = 0;
  for (let i = 0; i < 4; i += 1) {
    const d = dirs[i];
    if (!Number.isFinite(d)) continue;
    const r = (d * Math.PI) / 180;
    sinSum += Math.sin(r) * weights[i];
    cosSum += Math.cos(r) * weights[i];
  }
  const dir = ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360;
  return { speed, dir };
}

export interface WindFlowOptions {
  rowStep?: number;
  colStep?: number;
  minSpeed?: number;
}

export function buildWindFlow(grid: GridData, phase: number, options: WindFlowOptions = {}): WindFlowCollection {
  const { lat0, lon0, latStep, lonStep, nlat, nlon } = grid;
  const speedValues = sanitize(grid.values.ws, nlat, nlon);
  const dirValues = sanitize(grid.values.wd, nlat, nlon);
  const features: WindFlowCollection['features'] = [];

  // Dense seeds for smooth "Windy"-style streaks.
  const rowStep = Math.max(1, Math.round(options.rowStep ?? 1));
  const colStep = Math.max(1, Math.round(options.colStep ?? 1));
  const minSpeed = options.minSpeed ?? 0.8;

  for (let row = 0; row < nlat; row += rowStep) {
    for (let col = 0; col < nlon; col += colStep) {
      const index = row * nlon + col;
      const speed = speedValues[index];
      const dir = dirValues[index];
      if (!Number.isFinite(speed) || !Number.isFinite(dir) || speed < minSpeed) continue;

      const baseLat = lat0 + row * latStep;
      const baseLon = lon0 + col * lonStep;

      // Deterministic jitter so lines don't form a rigid grid.
      const jitterA = Math.sin(row * 12.9898 + col * 78.233) * 0.45;
      const jitterB = Math.cos(row * 93.9898 + col * 47.233) * 0.45;
      let lat = baseLat + jitterA * latStep;
      let lon = baseLon + jitterB * lonStep;

      // Build a longer streamline, then show a sliding window to create flow animation.
      const total = 16;
      const windowSize = 8;
      const path: [number, number][] = [];
      const speeds: number[] = [];

      for (let step = 0; step < total; step += 1) {
        const sample = sampleWindAt(lat0, lon0, latStep, lonStep, nlat, nlon, speedValues, dirValues, lat, lon);
        if (!sample) break;
        const s = sample.speed;
        speeds.push(s);
        // meteorological direction: wind comes FROM dir; flow goes TO dir+180
        const flowBearing = ((sample.dir + 180) % 360) * (Math.PI / 180);
        const along = 0.16 + s * 0.022; // degrees per step (scaled by speed)

        const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.25);
        lat += Math.cos(flowBearing) * along;
        lon += (Math.sin(flowBearing) * along) / cosLat;

        if (lon > 180) lon -= 360;
        if (lon < -180) lon += 360;
        if (lat > 85 || lat < -85) break;
        path.push([lon, lat]);
      }

      if (path.length < windowSize + 1) continue;

      const avgSpeed = speeds.reduce((a, b) => a + b, 0) / Math.max(speeds.length, 1);
      const speedFactor = 0.35 + Math.min(avgSpeed, 25) * 0.04;
      const seedPhase = (row * 0.73 + col * 0.41) * 2.0;
      const maxStart = path.length - windowSize;
      const offset = ((phase * speedFactor + seedPhase) % (maxStart + 0.0001) + (maxStart + 0.0001)) % (maxStart + 0.0001);
      const start = Math.floor(offset);
      const t = offset - start;
      const end = Math.min(start + windowSize, path.length - 1);

      const coords: [number, number][] = [];
      for (let i = start; i <= end; i += 1) {
        const p = path[i];
        const n = path[Math.min(i + 1, path.length - 1)];
        // sub-step interpolation for smooth motion
        const x = p[0] + (n[0] - p[0]) * t;
        const y = p[1] + (n[1] - p[1]) * t;
        coords.push([x, y]);
      }

      // Skip segments that cross the antimeridian awkwardly (long jump).
      let broken = false;
      for (let i = 1; i < coords.length; i += 1) {
        if (Math.abs(coords[i][0] - coords[i - 1][0]) > 120) { broken = true; break; }
      }
      if (broken || coords.length < 4) continue;

      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords },
        properties: { speed: Math.round(avgSpeed * 10) / 10 },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

export function buildGraticule(): FeatureCollection<LineString> {
  const features: FeatureCollection<LineString>['features'] = [];

  for (let lat = -60; lat <= 60; lat += 30) {
    const coordinates: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 5) coordinates.push([lon, lat]);
    features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: {} });
  }

  for (let lon = -180; lon < 180; lon += 30) {
    const coordinates: [number, number][] = [];
    for (let lat = -80; lat <= 80; lat += 5) coordinates.push([lon, lat]);
    features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: {} });
  }

  return { type: 'FeatureCollection', features };
}

/* ------------------------------------------------------------------ */
/*  День и ночь                                                        */
/* ------------------------------------------------------------------ */

const SUN_RAD = Math.PI / 180;

export interface SunPosition {
  declination: number;
  longitude: number;
}

export function sunPosition(date: Date): SunPosition {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - start) / 86_400_000);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;

  // Approximate solar declination and equation of time.
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const eqTimeMinutes =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Subsolar longitude: 180 at 00:00 UTC, 0 at 12:00 UTC, moves westward.
  let longitude = 180 - (utcHours * 15 + eqTimeMinutes / 4);
  // Normalize to [-180, 180]
  longitude = ((((longitude + 180) % 360) + 360) % 360) - 180;

  return { declination, longitude };
}

function sunAltitudeDeg(latDeg: number, lonDeg: number, sun: SunPosition): number {
  const lat = latDeg * SUN_RAD;
  const hourAngle = (lonDeg - sun.longitude) * SUN_RAD;
  const sinAlt =
    Math.sin(lat) * Math.sin(sun.declination) +
    Math.cos(lat) * Math.cos(sun.declination) * Math.cos(hourAngle);
  return Math.asin(Math.min(1, Math.max(-1, sinAlt))) / SUN_RAD;
}

function smoothstep01(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

function smootherstep01(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function renderNightOverlay(date: Date, size = 1024): HTMLCanvasElement {
  const sun = sunPosition(date);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return canvas;

  const image = context.createImageData(size, size);
  const data = image.data;

  for (let row = 0; row < size; row += 1) {
    const lat = latFromMercatorRow(row, size);
    for (let col = 0; col < size; col += 1) {
      const lon = ((col + 0.5) / size) * 360 - 180;
      const alt = sunAltitudeDeg(lat, lon, sun);

      // Wide, smooth terminator: -18° (deep night) .. +18° (full day).
      const k = smootherstep01((alt + 18) / 36); // 0 = night, 1 = day
      const offset = (row * size + col) * 4;

      if (k >= 0.5) {
        // Day side: soft white tint, stronger toward full daylight.
        const day = smoothstep01((k - 0.5) / 0.5);
        const a = 0.02 + day * 0.16;
        data[offset] = 255;
        data[offset + 1] = 250;
        data[offset + 2] = 242;
        data[offset + 3] = Math.round(a * 255);
      } else {
        // Night side: black shadow, stronger toward deep night.
        const night = smoothstep01((0.5 - k) / 0.5);
        const a = night * 0.82;
        data[offset] = 0;
        data[offset + 1] = 0;
        data[offset + 2] = 0;
        data[offset + 3] = Math.round(a * 255);
      }
    }
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

export interface CityLightProperties {
  intensity: number;
}

export function buildCityLights(
  cities: ReadonlyArray<readonly [number, number]>,
  date: Date,
): FeatureCollection<Point, CityLightProperties> {
  const sun = sunPosition(date);
  const features: FeatureCollection<Point, CityLightProperties>['features'] = [];

  for (const [lat, lon] of cities) {
    const alt = sunAltitudeDeg(lat, lon, sun);
    // Lights appear after sunset, strongest in deep night.
    if (alt > 0) continue;
    const intensity = Math.min(Math.max((-alt) / 10, 0.15), 1);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: { intensity: Math.round(intensity * 100) / 100 },
    });
  }

  return { type: 'FeatureCollection', features };
}
