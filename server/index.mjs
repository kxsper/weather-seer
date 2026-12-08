import express from 'express';
import compression from 'compression';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  getForecast,
  getGrid,
  getRadar,
  geocode,
  parseCoord,
  reversePlace,
  UpstreamError,
} from './upstream.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || (process.env.NODE_ENV === 'production' ? 3000 : 3001);
const STARTED_AT = Date.now();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());

/* ------------------------------------------------------------------ */
/*  Безопасность                                                       */
/* ------------------------------------------------------------------ */

const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com https://tiles.openfreemap.org",
  "img-src 'self' data: blob: https://services.arcgisonline.com https://tiles.openfreemap.org https://*.rainviewer.com https://demotiles.maplibre.org",
  "connect-src 'self' https://services.arcgisonline.com https://tiles.openfreemap.org https://*.rainviewer.com https://demotiles.maplibre.org",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-ancestors 'self'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(self), camera=(), microphone=(), payment=(), usb=()',
  );
  next();
});

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

/* ------------------------------------------------------------------ */
/*  API                                                                */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'weather-seer',
    uptime: Math.round((Date.now() - STARTED_AT) / 1000),
    now: new Date().toISOString(),
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    name: 'Погодный провидец',
    version: '1.0.0',
    providers: ['Open-Meteo', 'RainViewer', 'OpenFreeMap', 'OpenStreetMap'],
  });
});

app.get('/api/forecast', async (req, res) => {
  const lat = parseCoord(req.query.lat, -90, 90, 'lat');
  const lon = parseCoord(req.query.lon, -180, 180, 'lon');
  const data = await getForecast(lat, lon);
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=900');
  res.json(data);
});

app.get('/api/geocode', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    res.json({ results: [] });
    return;
  }
  const language = /^[a-z]{2}$/.test(String(req.query.lang || '')) ? String(req.query.lang) : 'ru';
  const data = await geocode(q, language);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.json(data);
});

app.get('/api/place', async (req, res) => {
  const lat = parseCoord(req.query.lat, -90, 90, 'lat');
  const lon = parseCoord(req.query.lon, -180, 180, 'lon');
  const place = await reversePlace(lat, lon);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.json(place);
});

app.get('/api/grid', async (_req, res) => {
  const data = await getGrid();
  res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=1800');
  res.json(data);
});

app.get('/api/radar', async (_req, res) => {
  const data = await getRadar();
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json(data);
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Неизвестный метод API' });
});

/* ------------------------------------------------------------------ */
/*  Статика                                                            */
/* ------------------------------------------------------------------ */

if (existsSync(DIST)) {
  app.use(
    express.static(DIST, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(503)
      .type('text/plain; charset=utf-8')
      .send('Сборка ещё не готова. Выполните `npm run build`, затем `npm start`.');
  });
}

/* ------------------------------------------------------------------ */
/*  Ошибки                                                             */
/* ------------------------------------------------------------------ */

app.use((error, _req, res, _next) => {
  if (res.headersSent) return;

  if (error instanceof UpstreamError) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
  console.error('[server]', error);
  res.status(500).json({ error: message });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`✓ Погодный провидец: http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`);
});
