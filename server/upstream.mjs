/**
 * Upstream data layer.
 *
 * Все внешние запросы идут через сервер: это даёт единый кэш, защищает
 * от лимитов Open-Meteo и позволяет не светить ключи (если появятся).
 */

const USER_AGENT =
  process.env.PUBLIC_URL
    ? `WeatherSeer/1.0 (+${process.env.PUBLIC_URL})`
    : 'WeatherSeer/1.0 (educational weather map)';

export class UpstreamError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
  }
}

async function fetchJson(url, { timeout = 12_000, headers = {} } = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...headers,
      },
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    throw new UpstreamError(
      error?.name === 'TimeoutError' ? 'Источник данных не ответил вовремя' : 'Источник данных недоступен',
    );
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new UpstreamError(
      `Источник ответил ${response.status}`,
      response.status === 429 ? 429 : 502,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new UpstreamError('Источник вернул некорректные данные');
  }
}

/* ------------------------------------------------------------------ */
/*  Небольшой кэш с дедупликацией запросов и «устаревшими» данными.    */
/* ------------------------------------------------------------------ */

const cache = new Map();
const MAX_ENTRIES = 600;

function pruneCache() {
  if (cache.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (!entry.pending && now - entry.at > 24 * 60 * 60 * 1000) cache.delete(key);
  }
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/**
 * @template T
 * @param {string} key
 * @param {number} ttlMs
 * @param {() => Promise<T>} loader
 * @param {number} [staleMs] сколько отдавать устаревшее значение при ошибке
 * @returns {Promise<T>}
 */
function memo(key, ttlMs, loader, staleMs = ttlMs * 6) {
  const now = Date.now();
  const entry = cache.get(key);

  if (entry?.value !== undefined && now - entry.at < ttlMs) {
    return Promise.resolve(entry.value);
  }
  if (entry?.pending) return entry.pending;

  const pending = loader()
    .then((value) => {
      cache.set(key, { at: Date.now(), value, pending: null });
      pruneCache();
      return value;
    })
    .catch((error) => {
      if (entry?.value !== undefined && now - entry.at < staleMs) {
        console.warn(`[cache] отдаю устаревшие данные для ${key}: ${error.message}`);
        cache.set(key, { ...entry, pending: null });
        return entry.value;
      }
      cache.delete(key);
      throw error;
    });

  cache.set(key, { ...(entry || {}), pending });
  return pending;
}

/* ------------------------------------------------------------------ */
/*  Валидация                                                          */
/* ------------------------------------------------------------------ */

export function parseCoord(value, min, max, name) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    const error = new UpstreamError(`Некорректная координата: ${name}`, 400);
    throw error;
  }
  return Math.round(number * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/*  Прогноз Open-Meteo                                                 */
/* ------------------------------------------------------------------ */

const CURRENT_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'is_day',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'surface_pressure',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'visibility',
].join(',');

const HOURLY_FIELDS = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_direction_10m',
  'cloud_cover',
  'relative_humidity_2m',
  'is_day',
  'uv_index',
].join(',');

const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'sunrise',
  'sunset',
  'daylight_duration',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'uv_index_max',
].join(',');

export function getForecast(lat, lon) {
  const key = `forecast:${lat}:${lon}`;
  return memo(key, 8 * 60 * 1000, async () => {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: CURRENT_FIELDS,
      hourly: HOURLY_FIELDS,
      daily: DAILY_FIELDS,
      timezone: 'auto',
      forecast_days: '7',
      wind_speed_unit: 'ms',
      precipitation_unit: 'mm',
      temperature_unit: 'celsius',
    }).toString();

    const data = await fetchJson(url);
    if (!data || !data.current || !data.hourly || !data.daily) {
      throw new UpstreamError('Прогноз пришёл неполным');
    }
    return {
      ...data,
      fetchedAt: new Date().toISOString(),
    };
  });
}

/* ------------------------------------------------------------------ */
/*  Геокодинг и обратное геокодирование                                */
/* ------------------------------------------------------------------ */

export function geocode(query, language = 'ru') {
  const q = String(query || '').trim().slice(0, 120);
  if (q.length < 2) return Promise.resolve({ results: [] });

  return memo(`geo:${language}:${q.toLowerCase()}`, 24 * 60 * 60 * 1000, async () => {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.search = new URLSearchParams({
      name: q,
      count: '8',
      language,
      format: 'json',
    }).toString();

    const data = await fetchJson(url);
    const results = Array.isArray(data.results) ? data.results : [];
    return {
      results: results.map((item) => ({
        id: item.id,
        name: item.name,
        latitude: item.latitude,
        longitude: item.longitude,
        country: item.country || '',
        countryCode: item.country_code || '',
        admin1: item.admin1 || '',
        admin2: item.admin2 || '',
        feature: item.feature_code || '',
        population: item.population || 0,
        timezone: item.timezone || '',
      })),
    };
  });
}

/* Nominatim требует не больше одного запроса в секунду. */
let reverseChain = Promise.resolve();
let lastReverseAt = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function reverseLimited(task) {
  const run = reverseChain.then(async () => {
    const wait = lastReverseAt + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastReverseAt = Date.now();
    return task();
  });
  reverseChain = run.catch(() => {});
  return run;
}

export function reversePlace(lat, lon) {
  const key = `place:${lat.toFixed(2)}:${lon.toFixed(2)}`;
  return memo(`reverse:${key}`, 30 * 24 * 60 * 60 * 1000, () =>
    reverseLimited(async () => {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.search = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        format: 'jsonv2',
        'accept-language': 'ru',
        zoom: '10',
      }).toString();

      const data = await fetchJson(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        timeout: 12_000,
      });

      const address = data.address || {};
      const name =
        address.city ||
        address.town ||
        address.village ||
        address.hamlet ||
        address.municipality ||
        address.suburb ||
        address.county ||
        data.name ||
        'Точка на карте';

      const detail = [address.state, address.country].filter(Boolean).join(', ');

      return {
        name,
        detail: detail || data.display_name || '',
        country: address.country || '',
        countryCode: String(address.country_code || '').toUpperCase(),
        lat,
        lon,
      };
    }),
  );
}

/* ------------------------------------------------------------------ */
/*  Глобальная сетка погоды для тепловой карты                         */
/* ------------------------------------------------------------------ */

const GRID = {
  lat0: -75,
  lon0: -180,
  latStep: 15,
  lonStep: 15,
  nlat: 11,
  nlon: 24,
};

export function getGrid() {
  return memo(
    'grid:v1',
    20 * 60 * 1000,
    async () => {
      const lats = [];
      const lons = [];

      // Шаг по долготе не должен включать 180 (иначе дубль -180) — берём 24 точки.
      for (let i = 0; i < GRID.nlat; i += 1) {
        for (let j = 0; j < GRID.nlon; j += 1) {
          lats.push(GRID.lat0 + i * GRID.latStep);
          lons.push(GRID.lon0 + j * GRID.lonStep);
        }
      }

      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({
        latitude: lats.join(','),
        longitude: lons.join(','),
        current: 'temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m',
        wind_speed_unit: 'ms',
        timezone: 'GMT',
        cell_selection: 'nearest',
      }).toString();

      const data = await fetchJson(url, { timeout: 20_000 });
      const rows = Array.isArray(data) ? data : [data];
      if (rows.length !== lats.length) {
        throw new UpstreamError('Сетка погоды пришла неполной');
      }

      const values = { t: [], c: [], ws: [], wd: [] };
      for (const row of rows) {
        const current = row.current || {};
        values.t.push(Number.isFinite(current.temperature_2m) ? current.temperature_2m : null);
        values.c.push(Number.isFinite(current.cloud_cover) ? current.cloud_cover : null);
        values.ws.push(Number.isFinite(current.wind_speed_10m) ? current.wind_speed_10m : null);
        values.wd.push(Number.isFinite(current.wind_direction_10m) ? current.wind_direction_10m : null);
      }

      return {
        ...GRID,
        values,
        generatedAt: new Date().toISOString(),
        provider: 'Open-Meteo',
      };
    },
    24 * 60 * 60 * 1000,
  );
}

/* ------------------------------------------------------------------ */
/*  Радар RainViewer                                                   */
/* ------------------------------------------------------------------ */

export function getRadar() {
  return memo(
    'radar:v1',
    2 * 60 * 1000,
    async () => {
      const data = await fetchJson('https://api.rainviewer.com/public/weather-maps.json');

      const past = Array.isArray(data?.radar?.past) ? data.radar.past : [];
      const nowcast = Array.isArray(data?.radar?.nowcast) ? data.radar.nowcast : [];
      const infrared = Array.isArray(data?.satellite?.infrared) ? data.satellite.infrared : [];

      const frames = [
        ...past.map((frame) => ({ frame, kind: 'past' })),
        ...nowcast.map((frame) => ({ frame, kind: 'nowcast' })),
      ]
        .filter(({ frame }) => frame && typeof frame.path === 'string')
        .map(({ frame, kind }) => ({
          time: Number(frame.time) || 0,
          path: frame.path,
          kind,
        }))
        .sort((a, b) => a.time - b.time);

      return {
        host: typeof data?.host === 'string' ? data.host : 'https://tilecache.rainviewer.com',
        generated: Number(data?.generated) || Math.floor(Date.now() / 1000),
        frames,
        satellite: infrared
          .filter((frame) => frame && typeof frame.path === 'string')
          .map((frame) => ({ time: Number(frame.time) || 0, path: frame.path })),
      };
    },
    60 * 60 * 1000,
  );
}
