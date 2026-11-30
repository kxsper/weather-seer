import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getForecast, getGrid, getPlace, getRadar } from './api';
import { DEFAULT_CITY } from './lib/cities';
import { formatCoords } from './lib/weather';
import type { Forecast, GridData, LayerState, MapLayerKey, RadarData, SelectedPlace } from './types';
import { WeatherMap, type WeatherMapHandle } from './components/WeatherMap';
import { SearchBar } from './components/SearchBar';
import { LayerPanel } from './components/LayerPanel';
import { WeatherPanel, type ForecastStatus } from './components/WeatherPanel';
import { RadarTimeline } from './components/RadarTimeline';

type ToastKind = 'info' | 'error' | 'ok';

interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

const REFRESH_FORECAST_MS = 10 * 60 * 1000;
const REFRESH_GRID_MS = 20 * 60 * 1000;
const REFRESH_RADAR_MS = 5 * 60 * 1000;

const MOSCOW_CLOCK = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function initialPlace(): SelectedPlace {
  if (typeof window === 'undefined') return DEFAULT_CITY;
  const params = new URLSearchParams(window.location.search);
  const lat = Number(params.get('lat'));
  const lon = Number(params.get('lon'));
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    params.has('lat') &&
    params.has('lon')
  ) {
    return {
      lat,
      lon,
      name: (params.get('name') || '').slice(0, 80) || 'Точка на карте',
      detail: (params.get('detail') || '').slice(0, 140) || formatCoords(lat, lon),
    };
  }
  return DEFAULT_CITY;
}

function liveRadarIndex(radar: RadarData): number {
  let index = 0;
  radar.frames.forEach((frame, frameIndex) => {
    if (frame.kind === 'past') index = frameIndex;
  });
  return index;
}

export default function App() {
  const mapRef = useRef<WeatherMapHandle>(null);
  const [place, setPlace] = useState<SelectedPlace>(initialPlace);
  const [shouldFly, setShouldFly] = useState(false);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [status, setStatus] = useState<ForecastStatus>('loading');
  const [error, setError] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const coordsKeyRef = useRef('');

  const [grid, setGrid] = useState<GridData | null>(null);
  const [radar, setRadar] = useState<RadarData | null>(null);
  const [layers, setLayers] = useState<LayerState>({
    radar: true,
    temperature: true,
    clouds: false,
    wind: false,
    terrain: false,
    spin: true,
  });

  const [radarIndex, setRadarIndex] = useState(0);
  const [radarPlaying, setRadarPlaying] = useState(false);
  const [dockOpen, setDockOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth > 1120,
  );
  const [panelOpen, setPanelOpen] = useState(true);
  const [locating, setLocating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [splashGone, setSplashGone] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toastIdRef = useRef(0);
  const gridLoadingRef = useRef(false);
  const radarLoadingRef = useRef(false);
  const reverseSeqRef = useRef(0);
  const gridLoadedOnceRef = useRef(false);
  const radarLoadedOnceRef = useRef(false);

  const toast = useCallback((text: string, kind: ToastKind = 'info') => {
    toastIdRef.current += 1;
    const id = toastIdRef.current;
    setToasts((list) => [...list.slice(-2), { id, text, kind }]);
    window.setTimeout(() => {
      setToasts((list) => list.filter((item) => item.id !== id));
    }, 4800);
  }, []);

  /* ---------------------------------------------------------------- */
  /*  Данные: прогноз                                                  */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    const key = `${place.lat.toFixed(4)},${place.lon.toFixed(4)}`;
    if (coordsKeyRef.current !== key) {
      setForecast(null);
      coordsKeyRef.current = key;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError('');

    getForecast(place.lat, place.lon, controller.signal)
      .then((data) => {
        setForecast(data);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        setStatus('error');
        setError(cause instanceof ApiError ? cause.message : 'Не удалось получить прогноз.');
      });

    return () => controller.abort();
  }, [place.lat, place.lon, reloadToken]);

  useEffect(() => {
    const timer = window.setInterval(() => setReloadToken((value) => value + 1), REFRESH_FORECAST_MS);
    return () => window.clearInterval(timer);
  }, []);

  /* ---------------------------------------------------------------- */
  /*  Данные: слои и радар                                             */
  /* ---------------------------------------------------------------- */

  const loadGrid = useCallback(
    async (silent = false) => {
      if (gridLoadingRef.current) return;
      gridLoadingRef.current = true;
      try {
        const data = await getGrid();
        setGrid(data);
        if (!gridLoadedOnceRef.current && !silent) {
          gridLoadedOnceRef.current = true;
        }
      } catch {
        if (!silent) toast('Не удалось загрузить слой температуры. Попробуем позже.', 'error');
      } finally {
        gridLoadingRef.current = false;
        gridLoadedOnceRef.current = true;
      }
    },
    [toast],
  );

  const loadRadar = useCallback(
    async (silent = false) => {
      if (radarLoadingRef.current) return;
      radarLoadingRef.current = true;
      try {
        const data = await getRadar();
        if (data.frames.length > 0) {
          setRadar(data);
          if (!radarLoadedOnceRef.current) {
            setRadarIndex(liveRadarIndex(data));
          }
        }
      } catch {
        if (!silent) toast('Радар осадков временно недоступен.', 'error');
      } finally {
        radarLoadingRef.current = false;
        radarLoadedOnceRef.current = true;
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadGrid();
    void loadRadar();
    const gridTimer = window.setInterval(() => void loadGrid(true), REFRESH_GRID_MS);
    const radarTimer = window.setInterval(() => void loadRadar(true), REFRESH_RADAR_MS);
    return () => {
      window.clearInterval(gridTimer);
      window.clearInterval(radarTimer);
    };
  }, [loadGrid, loadRadar]);

  /* ---------------------------------------------------------------- */
  /*  Анимация радара                                                  */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!radarPlaying || !radar || radar.frames.length < 2) return;
    const timer = window.setInterval(() => {
      setRadarIndex((index) => (index + 1) % radar.frames.length);
    }, 460);
    return () => window.clearInterval(timer);
  }, [radarPlaying, radar]);

  /* ---------------------------------------------------------------- */
  /*  Синхронизация URL и часов                                        */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('lat', place.lat.toFixed(3));
    params.set('lon', place.lon.toFixed(3));
    if (place.name) params.set('name', place.name);
    if (place.detail) params.set('detail', place.detail);
    const next = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', next);
  }, [place]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  /* На широком экране слои показываем сразу после монтирования:
     окно приложения может получить финальный размер уже после первого рендера. */
  useEffect(() => {
    if (window.innerWidth > 1120) setDockOpen(true);
  }, []);

  useEffect(() => {
    if (splashGone) return;
    if (mapReady && (forecast || status === 'error')) {
      const timer = window.setTimeout(() => setSplashGone(true), 650);
      return () => window.clearTimeout(timer);
    }
    const fallback = window.setTimeout(() => setSplashGone(true), 15_000);
    return () => window.clearTimeout(fallback);
  }, [mapReady, forecast, status, splashGone]);

  /* ---------------------------------------------------------------- */
  /*  Действия                                                         */
  /* ---------------------------------------------------------------- */

  const resolveName = useCallback(async (lat: number, lon: number) => {
    const seq = reverseSeqRef.current + 1;
    reverseSeqRef.current = seq;
    try {
      const found = await getPlace(lat, lon);
      if (reverseSeqRef.current !== seq) return;
      setPlace((prev) => {
        if (Math.abs(prev.lat - lat) > 1e-4 || Math.abs(prev.lon - lon) > 1e-4) return prev;
        const name = found.name || prev.name;
        return {
          ...prev,
          name,
          detail: found.detail || prev.detail,
          country: found.country,
          countryCode: found.countryCode,
        };
      });
    } catch {
      /* оставляем координаты как название */
    }
  }, []);

  const selectPlace = useCallback((next: SelectedPlace) => {
    setShouldFly(true);
    setPlace(next);
    setPanelOpen(true);
    if (window.innerWidth <= 1120) setDockOpen(false);
  }, []);

  const handlePick = useCallback(
    (lat: number, lon: number) => {
      const roundedLat = Number(lat.toFixed(3));
      const roundedLon = Number(lon.toFixed(3));
      setShouldFly(false);
      setPanelOpen(true);
      setPlace({
        lat: roundedLat,
        lon: roundedLon,
        name: 'Точка на карте',
        detail: formatCoords(roundedLat, roundedLon),
      });
      void resolveName(lat, lon);
    },
    [resolveName],
  );

  const handleLocate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      toast('Браузер не поддерживает определение местоположения.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(3));
        const lon = Number(position.coords.longitude.toFixed(3));
        setShouldFly(true);
        setPanelOpen(true);
        setPlace({
          lat,
          lon,
          name: 'Моё местоположение',
          detail: formatCoords(lat, lon),
        });
        setLocating(false);
        void resolveName(lat, lon);
      },
      () => {
        setLocating(false);
        toast('Не удалось определить местоположение. Разрешите доступ к геолокации.', 'error');
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 300_000 },
    );
  }, [resolveName, toast]);

  const toggleLayer = useCallback(
    (key: MapLayerKey) => {
      if (key === 'radar' && !radar) {
        toast('Загружаем радар осадков…');
        void loadRadar();
      }
      if ((key === 'temperature' || key === 'clouds' || key === 'wind') && !grid) {
        void loadGrid();
      }
      setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
      if (key === 'radar' && layers.radar) setRadarPlaying(false);
    },
    [grid, layers.radar, loadGrid, loadRadar, radar, toast],
  );

  const handleShare = useCallback(async () => {
    const url = new URL(window.location.href);
    const params = new URLSearchParams();
    params.set('lat', place.lat.toFixed(3));
    params.set('lon', place.lon.toFixed(3));
    if (place.name) params.set('name', place.name);
    if (place.detail) params.set('detail', place.detail);
    url.search = params.toString();
    try {
      await navigator.clipboard.writeText(url.toString());
      toast('Ссылка на это место скопирована.', 'ok');
    } catch {
      window.prompt('Скопируйте ссылку на место:', url.toString());
    }
  }, [place, toast]);

  const handleRetry = useCallback(() => setReloadToken((value) => value + 1), []);

  const handleMapError = useCallback(
    (message: string) => {
      toast(message, 'error');
    },
    [toast],
  );

  const liveTime = `${MOSCOW_CLOCK.format(clock)} МСК`;
  const timelineVisible = Boolean(radar && radar.frames.length > 0 && layers.radar);

  return (
    <div className={`app ${panelOpen ? '' : 'panel-hidden'}`}>
      <WeatherMap
        ref={mapRef}
        selected={place}
        layers={layers}
        grid={grid}
        radar={radar}
        radarIndex={radarIndex}
        shouldFly={shouldFly}
        onPick={handlePick}
        onReady={() => setMapReady(true)}
        onError={handleMapError}
      />

      <header className="topbar">
        <div className="brand">
          <span className="brand__logo" aria-hidden="true">
            <svg viewBox="0 0 40 40" width="26" height="26" fill="none">
              <defs>
                <linearGradient id="brand-grad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#7DD3FC" />
                  <stop offset="0.55" stopColor="#38BDF8" />
                  <stop offset="1" stopColor="#A78BFA" />
                </linearGradient>
              </defs>
              <circle cx="20" cy="20" r="14.5" stroke="url(#brand-grad)" strokeWidth="2.2" />
              <path d="M5.8 20h28.4M20 5.5c3.9 3.9 6 9 6 14.5s-2.1 10.6-6 14.5c-3.9-3.9-6-9-6-14.5s2.1-10.6 6-14.5Z" stroke="url(#brand-grad)" strokeWidth="1.7" />
              <path d="M9 12.5c3.2 1.9 7 3 11 3s7.8-1.1 11-3M9 27.5c3.2-1.9 7-3 11-3s7.8 1.1 11 3" stroke="url(#brand-grad)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="brand__text">
            <span className="brand__title">Погодный провидец</span>
            <span className="brand__subtitle">3D-карта погоды планеты</span>
          </span>
        </div>

        <SearchBar onSelect={selectPlace} onLocate={handleLocate} locating={locating} />

        <div className="topbar__right">
          <span className="live-pill" title="Московское время · данные обновляются автоматически">
            <span className="live-pill__dot" />
            LIVE
            <span className="live-pill__time">{liveTime}</span>
          </span>
          <button
            type="button"
            className={`icon-button topbar__layers ${dockOpen ? 'is-active' : ''}`}
            onClick={() => setDockOpen((open) => !open)}
            aria-label={dockOpen ? 'Скрыть слои погоды' : 'Показать слои погоды'}
            aria-expanded={dockOpen}
            title={dockOpen ? 'Скрыть слои погоды' : 'Показать слои погоды'}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" />
              <path d="m4 12 8 4.2 8-4.2M4 16.5l8 4.2 8-4.2" />
            </svg>
          </button>
        </div>
      </header>

      <LayerPanel
        layers={layers}
        onToggle={toggleLayer}
        radarAvailable={Boolean(radar && radar.frames.length > 0)}
        gridAvailable={Boolean(grid)}
        open={dockOpen}
        onClose={() => setDockOpen(false)}
      />
      <button
        type="button"
        className={`dock-backdrop ${dockOpen ? 'is-open' : ''}`}
        aria-label="Закрыть панель слоёв"
        onClick={() => setDockOpen(false)}
      />

      <div className={`panel-slot ${panelOpen ? '' : 'is-hidden'}`}>
        <WeatherPanel
          place={place}
          forecast={forecast}
          status={status}
          error={error}
          onRetry={handleRetry}
          onShare={handleShare}
          onClose={() => setPanelOpen(false)}
        />
      </div>

      <button
        type="button"
        className={`panel-invoke ${panelOpen ? '' : 'is-visible'}`}
        onClick={() => setPanelOpen(true)}
        aria-label="Показать панель погоды"
        aria-hidden={panelOpen}
        tabIndex={panelOpen ? -1 : 0}
        title="Показать панель погоды"
      >
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
          <path d="M14.5 4.5v15" />
        </svg>
        <span>Погода</span>
      </button>

      {timelineVisible && radar && (
        <RadarTimeline
          radar={radar}
          index={radarIndex}
          playing={radarPlaying}
          timeZone={forecast?.timezone ?? 'UTC'}
          onIndex={setRadarIndex}
          onPlaying={setRadarPlaying}
          onClose={() => {
            setRadarPlaying(false);
            setLayers((prev) => ({ ...prev, radar: false }));
          }}
        />
      )}

      <div className="map-controls">
        <button type="button" className="map-ctrl" onClick={() => mapRef.current?.zoomIn()} aria-label="Приблизить">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button type="button" className="map-ctrl" onClick={() => mapRef.current?.zoomOut()} aria-label="Отдалить">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M5 12h14" />
          </svg>
        </button>
        <button type="button" className="map-ctrl" onClick={() => mapRef.current?.resetView()} aria-label="Сбросить вид глобуса">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17" />
          </svg>
        </button>
        <button
          type="button"
          className={`map-ctrl ${layers.spin ? 'is-active' : ''}`}
          onClick={() => setLayers((prev) => ({ ...prev, spin: !prev.spin }))}
          aria-label={layers.spin ? 'Остановить вращение глобуса' : 'Включить вращение глобуса'}
          aria-pressed={layers.spin}
        >
          {layers.spin ? (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <rect x="7" y="6" width="3.6" height="12" rx="1.2" />
              <rect x="13.4" y="6" width="3.6" height="12" rx="1.2" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 11a8 8 0 1 0-2.1 5.9" />
              <path d="M20 4.5V11h-6.5" />
            </svg>
          )}
        </button>
      </div>

      <p className="attribution">
        © OpenStreetMap · OpenFreeMap · Open-Meteo · RainViewer
      </p>

      <div className="toasts" aria-live="polite">
        {toasts.map((item) => (
          <div className={`toast toast--${item.kind}`} key={item.id}>
            <span className="toast__dot" aria-hidden="true" />
            <span>{item.text}</span>
          </div>
        ))}
      </div>

      <div className={`splash ${splashGone ? 'is-hidden' : ''}`} aria-hidden={splashGone}>
        <div className="splash__inner">
          <div className="splash__orbit">
            <span className="splash__core">
              <svg viewBox="0 0 48 48" width="38" height="38" fill="none">
                <defs>
                  <linearGradient id="splash-grad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#7DD3FC" />
                    <stop offset="0.6" stopColor="#38BDF8" />
                    <stop offset="1" stopColor="#A78BFA" />
                  </linearGradient>
                </defs>
                <circle cx="24" cy="24" r="17" stroke="url(#splash-grad)" strokeWidth="2.6" />
                <path d="M7 24h34M24 6.5c4.6 4.6 7 11 7 17.5s-2.4 12.9-7 17.5c-4.6-4.6-7-11-7-17.5s2.4-12.9 7-17.5Z" stroke="url(#splash-grad)" strokeWidth="2" />
                <path d="M10.5 15c3.7 2.2 8.3 3.5 13.5 3.5s9.8-1.3 13.5-3.5M10.5 33c3.7-2.2 8.3-3.5 13.5-3.5s9.8 1.3 13.5 3.5" stroke="url(#splash-grad)" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
          </div>
          <h1 className="splash__title">Погодный провидец</h1>
          <p className="splash__text">Собираем погоду всей планеты…</p>
          <div className="splash__bar">
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}
