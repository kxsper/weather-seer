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

export type WindCollection = FeatureCollection<Point, { speed: number; bearing: number }>;

export function buildWindCollection(grid: GridData): WindCollection {
  const features: WindCollection['features'] = [];

  for (let row = 0; row < grid.nlat; row += 1) {
    for (let col = 0; col < grid.nlon; col += 1) {
      const index = row * grid.nlon + col;
      const speed = grid.values.ws[index];
      const direction = grid.values.wd[index];
      if (speed === null || direction === null || !Number.isFinite(speed) || !Number.isFinite(direction)) {
        continue;
      }
      if (speed < 0.6) continue;

      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [grid.lon0 + col * grid.lonStep, grid.lat0 + row * grid.latStep],
        },
        properties: {
          speed: Math.round(speed * 10) / 10,
          bearing: (direction + 180) % 360,
        },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

/** Белая стрелка, которая превращается в SDF-иконку средствами MapLibre. */
export function createWindArrowImage(): ImageData | null {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;

  context.translate(size / 2, size / 2);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.moveTo(0, -17);
  context.lineTo(9, -4);
  context.lineTo(3.4, -4);
  context.lineTo(3.4, 16);
  context.lineTo(-3.4, 16);
  context.lineTo(-3.4, -4);
  context.lineTo(-9, -4);
  context.closePath();
  context.fill();

  return context.getImageData(0, 0, size, size);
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
