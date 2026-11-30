import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Marker,
  Map as MapLibreMap,
  setWorkerUrl,
  type AddLayerObject,
  type ExpressionSpecification,
  type GeoJSONSource,
  type ImageSource,
  type RasterTileSource,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

import type { GridData, LayerState, RadarData, SelectedPlace } from '../types';
import {
  OVERLAY_COORDINATES,
  buildGraticule,
  buildWindCollection,
  createWindArrowImage,
  renderCloudOverlay,
  renderTemperatureOverlay,
} from '../lib/overlays';

interface WeatherMapProps {
  selected: SelectedPlace | null;
  layers: LayerState;
  grid: GridData | null;
  radar: RadarData | null;
  radarIndex: number;
  shouldFly: boolean;
  onPick: (lat: number, lon: number) => void;
  onReady: () => void;
  onError: (message: string) => void;
}

export interface WeatherMapHandle {
  resetView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';

const SOURCE_TEMP = 'weather-temperature-source';
const SOURCE_CLOUDS = 'weather-clouds-source';
const SOURCE_WIND = 'weather-wind-source';
const SOURCE_RADAR = 'weather-radar-source';
const SOURCE_TERRAIN = 'weather-terrain-source';

const LAYER_TEMP = 'weather-temperature';
const LAYER_CLOUDS = 'weather-clouds';
const LAYER_WIND = 'weather-wind';
const LAYER_RADAR = 'weather-radar';
const LAYER_HILLSHADE = 'weather-hillshade';
const LAYER_GRATICULE = 'weather-graticule';

setWorkerUrl(maplibreWorkerUrl);

/* Базовый стиль подписывает объекты латиницей. Показываем русские названия
   и убираем административные области — на карте остаются страны и города. */
const RUSSIAN_NAME = [
  'coalesce',
  ['get', 'name:ru'],
  ['get', 'name:en'],
  ['get', 'name'],
] as unknown as ExpressionSpecification;

const HIDDEN_ADMIN_LAYERS = new Set(['place_state', 'boundary_state']);

/* Города подключаются постепенно: чем ближе камера, тем больше подписей. */
const PLACE_ZOOM_RANGE: Record<string, [number, number]> = {
  place_country_major: [0, 7.5],
  place_country_minor: [0, 8],
  place_country_other: [0, 8],
  place_city_large: [2.4, 14],
  place_city: [4, 14],
  place_town: [6, 15],
  place_village: [8, 14],
  place_suburb: [10, 15],
  place_other: [11, 14],
};

function configureLabels(map: MapLibreMap) {
  const layers = [...(map.getStyle().layers ?? [])];
  for (const layer of layers) {
    if (!map.getLayer(layer.id)) continue;
    if (HIDDEN_ADMIN_LAYERS.has(layer.id)) {
      map.removeLayer(layer.id);
      continue;
    }
    if (layer.type !== 'symbol') continue;
    const sourceLayer = layer['source-layer'];
    if (sourceLayer !== 'place' && sourceLayer !== 'water_name') continue;

    map.setLayoutProperty(layer.id, 'text-field', RUSSIAN_NAME);
    const range = PLACE_ZOOM_RANGE[layer.id];
    if (range) map.setLayerZoomRange(layer.id, range[0], range[1]);
  }
}

function firstLabelLayer(map: MapLibreMap): string | undefined {
  return map
    .getStyle()
    .layers?.find((layer) => layer.type === 'symbol' && !layer.id.startsWith('weather-'))?.id;
}

function radarTileUrl(radar: RadarData, path: string): string {
  return `${radar.host}${path}/256/{z}/{x}/{y}/2/1_1.png`;
}

export const WeatherMap = forwardRef<WeatherMapHandle, WeatherMapProps>(function WeatherMap(
  { selected, layers, grid, radar, radarIndex, shouldFly, onPick, onReady, onError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const spinRef = useRef(layers.spin);
  const pauseSpinUntilRef = useRef(0);
  const firstSelectionRef = useRef(true);
  const tempCacheRef = useRef<string | null>(null);
  const cloudCacheRef = useRef<string | null>(null);
  const [styleReady, setStyleReady] = useState(false);

  const onPickRef = useRef(onPick);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onPickRef.current = onPick;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onPick, onReady, onError]);

  useImperativeHandle(
    ref,
    () => ({
      resetView() {
        mapRef.current?.flyTo({
          center: [26, 24],
          zoom: 0.95,
          pitch: 0,
          bearing: 0,
          duration: 1500,
          essential: true,
        });
      },
      zoomIn() {
        mapRef.current?.zoomIn({ duration: 280 });
      },
      zoomOut() {
        mapRef.current?.zoomOut({ duration: 280 });
      },
    }),
    [],
  );

  useEffect(() => {
    spinRef.current = layers.spin;
  }, [layers.spin]);

  /* -------------------------------------------------------------- */
  /*  Инициализация карты                                           */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: STYLE_URL,
        center: [26, 24],
        zoom: 0.95,
        minZoom: 0.35,
        maxZoom: 12,
        maxPitch: 55,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: false,
        maplibreLogo: false,
        fadeDuration: 150,
      });
    } catch (error) {
      console.error(error);
      onErrorRef.current('WebGL недоступен: браузер не может показать 3D-глобус.');
      return;
    }

    mapRef.current = map;

    const pauseSpin = () => {
      pauseSpinUntilRef.current = Date.now() + 15_000;
    };

    map.on('click', (event) => {
      const { lat, lng } = event.lngLat;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      pauseSpin();
      onPickRef.current(lat, lng);
    });
    map.on('mousedown', pauseSpin);
    map.on('touchstart', pauseSpin);
    map.on('wheel', pauseSpin);

    map.on('error', (event) => {
      const message = event?.error?.message ?? 'Ошибка карты';
      if (!/Failed to fetch|AbortError|404/i.test(message)) {
        console.warn('[map]', message);
      }
    });

    map.on('style.load', () => {
      map.setProjection({ type: 'globe' });
      configureLabels(map);
      map.setSky({
        'sky-color': '#04060f',
        'horizon-color': '#0b1731',
        'atmosphere-blend': 1,
        'sky-horizon-blend': 0.85,
      });
    });

    map.on('load', () => {
      const beforeLabels = firstLabelLayer(map);

      const add = (layer: AddLayerObject) => {
        if (beforeLabels && map.getLayer(beforeLabels)) {
          map.addLayer(layer, beforeLabels);
        } else {
          map.addLayer(layer);
        }
      };

      map.addSource('weather-graticule-source', {
        type: 'geojson',
        data: buildGraticule(),
      });
      add({
        id: LAYER_GRATICULE,
        type: 'line',
        source: 'weather-graticule-source',
        maxzoom: 4.5,
        paint: {
          'line-color': 'rgba(125, 211, 252, 0.16)',
          'line-width': 0.7,
        },
      });

      map.addSource(SOURCE_TEMP, {
        type: 'image',
        coordinates: OVERLAY_COORDINATES,
      });
      add({
        id: LAYER_TEMP,
        type: 'raster',
        source: SOURCE_TEMP,
        layout: { visibility: 'none' },
        paint: {
          'raster-opacity': 0.62,
          'raster-opacity-transition': { duration: 450 },
          'raster-fade-duration': 250,
          'raster-resampling': 'linear',
        },
      });

      map.addSource(SOURCE_CLOUDS, {
        type: 'image',
        coordinates: OVERLAY_COORDINATES,
      });
      add({
        id: LAYER_CLOUDS,
        type: 'raster',
        source: SOURCE_CLOUDS,
        layout: { visibility: 'none' },
        paint: {
          'raster-opacity': 0.58,
          'raster-opacity-transition': { duration: 450 },
          'raster-fade-duration': 250,
          'raster-resampling': 'linear',
        },
      });

      const arrow = createWindArrowImage();
      if (arrow) {
        map.addImage('weather-wind-arrow', arrow, { sdf: true });
      }
      map.addSource(SOURCE_WIND, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      add({
        id: LAYER_WIND,
        type: 'symbol',
        source: SOURCE_WIND,
        maxzoom: 5.5,
        layout: {
          visibility: 'none',
          'icon-image': 'weather-wind-arrow',
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'icon-size': [
            'interpolate',
            ['linear'],
            ['get', 'speed'],
            0,
            0.22,
            5,
            0.34,
            10,
            0.5,
            18,
            0.68,
            30,
            0.86,
          ],
        },
        paint: {
          'icon-color': [
            'interpolate',
            ['linear'],
            ['get', 'speed'],
            0,
            'rgba(148, 197, 255, 0.5)',
            4,
            'rgba(96, 165, 250, 0.8)',
            8,
            'rgba(167, 139, 250, 0.9)',
            14,
            'rgba(244, 114, 182, 0.95)',
            22,
            'rgba(251, 146, 60, 1)',
          ],
          'icon-opacity': 0.9,
        },
      });

      setStyleReady(true);
      onReadyRef.current();
    });

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
      setStyleReady(false);
    };
  }, []);

  /* -------------------------------------------------------------- */
  /*  Видимость слоёв                                                */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const set = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      }
    };
    set(LAYER_TEMP, layers.temperature);
    set(LAYER_CLOUDS, layers.clouds);
    set(LAYER_WIND, layers.wind);
    set(LAYER_RADAR, layers.radar);
  }, [layers, styleReady]);

  /* -------------------------------------------------------------- */
  /*  Тепловая карта и облачность                                    */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !grid) return;
    if (tempCacheRef.current === grid.generatedAt) return;

    const canvas = renderTemperatureOverlay(grid);
    const source = map.getSource(SOURCE_TEMP) as ImageSource | undefined;
    source?.updateImage({ image: canvas, coordinates: OVERLAY_COORDINATES });
    tempCacheRef.current = grid.generatedAt;
  }, [grid, styleReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !grid || !layers.clouds) return;
    if (cloudCacheRef.current === grid.generatedAt) return;

    const canvas = renderCloudOverlay(grid);
    const source = map.getSource(SOURCE_CLOUDS) as ImageSource | undefined;
    source?.updateImage({ image: canvas, coordinates: OVERLAY_COORDINATES });
    cloudCacheRef.current = grid.generatedAt;
  }, [grid, styleReady, layers.clouds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !grid) return;
    const source = map.getSource(SOURCE_WIND) as GeoJSONSource | undefined;
    source?.setData(buildWindCollection(grid));
  }, [grid, styleReady]);

  /* -------------------------------------------------------------- */
  /*  Радар                                                          */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !radar) return;
    const frame = radar.frames[radarIndex] ?? radar.frames[radar.frames.length - 1];
    if (!frame) return;

    const url = radarTileUrl(radar, frame.path);
    const source = map.getSource(SOURCE_RADAR) as RasterTileSource | undefined;

    if (source) {
      source.setTiles([url]);
      return;
    }

    map.addSource(SOURCE_RADAR, {
      type: 'raster',
      tiles: [url],
      tileSize: 256,
      minzoom: 0,
      maxzoom: 12,
      attribution: 'RainViewer',
    });

    const layer: AddLayerObject = {
      id: LAYER_RADAR,
      type: 'raster',
      source: SOURCE_RADAR,
      layout: { visibility: layers.radar ? 'visible' : 'none' },
      paint: {
        'raster-opacity': 0.8,
        'raster-opacity-transition': { duration: 300 },
        'raster-fade-duration': 0,
      },
    };

    const before = firstLabelLayer(map);
    if (before && map.getLayer(before)) map.addLayer(layer, before);
    else map.addLayer(layer);
  }, [radar, radarIndex, styleReady, layers.radar]);

  /* -------------------------------------------------------------- */
  /*  Рельеф                                                         */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    if (layers.terrain) {
      if (!map.getSource(SOURCE_TERRAIN)) {
        map.addSource(SOURCE_TERRAIN, {
          type: 'raster-dem',
          url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json',
          tileSize: 256,
        });
      }
      map.setTerrain({ source: SOURCE_TERRAIN, exaggeration: 1.2 });

      if (!map.getLayer(LAYER_HILLSHADE)) {
        const layer: AddLayerObject = {
          id: LAYER_HILLSHADE,
          type: 'hillshade',
          source: SOURCE_TERRAIN,
          paint: {
            'hillshade-exaggeration': 0.35,
            'hillshade-shadow-color': 'rgba(2, 6, 23, 0.85)',
            'hillshade-highlight-color': 'rgba(148, 163, 184, 0.55)',
            'hillshade-accent-color': 'rgba(56, 189, 248, 0.35)',
          },
        };
        const before = map.getLayer(LAYER_GRATICULE) ? LAYER_GRATICULE : firstLabelLayer(map);
        if (before && map.getLayer(before)) map.addLayer(layer, before);
        else map.addLayer(layer);
      }
    } else {
      map.setTerrain(null);
      if (map.getLayer(LAYER_HILLSHADE)) map.removeLayer(LAYER_HILLSHADE);
    }
  }, [layers.terrain, styleReady]);

  /* -------------------------------------------------------------- */
  /*  Маркер выбранной точки                                         */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !selected) return;

    if (!markerRef.current) {
      const element = document.createElement('div');
      element.className = 'map-pin';
      element.setAttribute('aria-hidden', 'true');
      const pulse = document.createElement('span');
      pulse.className = 'map-pin__pulse';
      const dot = document.createElement('span');
      dot.className = 'map-pin__dot';
      const label = document.createElement('span');
      label.className = 'map-pin__label';
      element.append(pulse, dot, label);

      markerRef.current = new Marker({ element, anchor: 'center' })
        .setLngLat([selected.lon, selected.lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([selected.lon, selected.lat]);
    }

    const label = markerRef.current.getElement().querySelector('.map-pin__label');
    if (label) label.textContent = selected.name;

    const point = map.project([selected.lon, selected.lat]);
    const width = map.getContainer().clientWidth;
    const height = map.getContainer().clientHeight;
    const distance = Math.hypot(point.x - width / 2, point.y - height / 2);

    if (firstSelectionRef.current) {
      firstSelectionRef.current = false;
    } else if (shouldFly && distance > Math.min(width, height) * 0.3) {
      pauseSpinUntilRef.current = Date.now() + 2500;
      map.flyTo({
        center: [selected.lon, selected.lat],
        zoom: Math.max(map.getZoom(), 2.5),
        duration: 1700,
        curve: 1.4,
        essential: true,
      });
    }
  }, [selected, styleReady]);

  /* -------------------------------------------------------------- */
  /*  Автовращение глобуса                                           */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    let frame = 0;
    let last = 0;

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      const map = mapRef.current;
      if (!map || !spinRef.current || document.hidden) return;
      if (time - last < 42) return;
      last = time;
      if (Date.now() < pauseSpinUntilRef.current) return;
      if (map.getZoom() > 3) return;

      const center = map.getCenter();
      map.setCenter([center.lng + 0.05, center.lat]);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="map-shell">
      <div className="map-stars" aria-hidden="true" />
      <div
        ref={containerRef}
        className="map-canvas"
        role="application"
        aria-label="Интерактивный 3D-глобус с погодой. Нажмите на точку, чтобы увидеть прогноз."
      />
      <div className="map-vignette" aria-hidden="true" />
      <div className="map-hint">
        <span className="map-hint__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
        </span>
        Нажмите на любую точку глобуса
      </div>
    </div>
  );
});
