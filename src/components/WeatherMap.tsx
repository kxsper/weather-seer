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
  type GeoJSONSource,
  type ImageSource,
  type RasterTileSource,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

import type { GridData, LayerState, RadarData, SelectedPlace } from '../types';
import { CITY_LIGHTS } from '../lib/cityLights';
import {
  OVERLAY_COORDINATES,
  buildCityLights,
  buildWindFlow,
  renderCloudOverlay,
  renderNightOverlay,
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
  locate: () => void;
}

const NAME_RU = [
  'coalesce',
  ['get', 'name:ru'],
  ['get', 'name:en'],
  ['get', 'name'],
] as unknown as import('maplibre-gl').ExpressionSpecification;

const LABEL_LAYERS: Array<AddLayerObject & { filter?: unknown; layout?: Record<string, unknown>; paint?: Record<string, unknown> }> = [
  {
    id: 'label-water',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'water_name',
    filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'class'], 'ocean']],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 8, 14],
      'text-letter-spacing': 0.08,
    },
    paint: {
      'text-color': '#d7efff',
      'text-halo-color': 'rgba(0, 18, 35, 0.85)',
      'text-halo-width': 1.2,
      'text-halo-blur': 0.4,
    },
  },
  {
    id: 'label-ocean',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'water_name',
    filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'class'], 'ocean']],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 0, 11, 3, 18],
      'text-letter-spacing': 0.22,
      'text-transform': 'uppercase',
      'text-max-width': 8,
    },
    paint: {
      'text-color': 'rgba(210, 236, 255, 0.82)',
      'text-halo-color': 'rgba(0, 15, 30, 0.75)',
      'text-halo-width': 1.1,
      'text-halo-blur': 0.3,
    },
  },
  {
    id: 'label-country-major',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 1,
    maxzoom: 7,
    filter: ['all', ['==', ['get', 'class'], 'country'], ['has', 'iso_a2'], ['<=', ['get', 'rank'], 2]],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 4, 16, 6, 20],
      'text-transform': 'uppercase',
      'text-letter-spacing': 0.12,
      'text-max-width': 8,
    },
    paint: {
      'text-color': '#f3f7fb',
      'text-halo-color': 'rgba(0, 0, 0, 0.85)',
      'text-halo-width': 1.4,
      'text-halo-blur': 0.4,
    },
  },
  {
    id: 'label-country-minor',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 2,
    maxzoom: 8,
    filter: ['all', ['==', ['get', 'class'], 'country'], ['has', 'iso_a2'], ['>', ['get', 'rank'], 2]],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 6, 15],
      'text-transform': 'uppercase',
      'text-letter-spacing': 0.1,
      'text-max-width': 8,
    },
    paint: {
      'text-color': '#eef4f8',
      'text-halo-color': 'rgba(0, 0, 0, 0.82)',
      'text-halo-width': 1.2,
      'text-halo-blur': 0.3,
    },
  },
  {
    id: 'label-state',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 4,
    maxzoom: 9,
    filter: ['all', ['==', ['get', 'class'], 'state']],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 14],
      'text-letter-spacing': 0.08,
      'text-transform': 'uppercase',
      'text-max-width': 8,
    },
    paint: {
      'text-color': 'rgba(236, 244, 250, 0.9)',
      'text-halo-color': 'rgba(0, 0, 0, 0.8)',
      'text-halo-width': 1.1,
      'text-halo-blur': 0.3,
    },
  },
  {
    id: 'label-city-large',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 3,
    maxzoom: 14,
    filter: ['all', ['==', ['get', 'class'], 'city'], ['<=', ['get', 'rank'], 3]],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 7, 15, 12, 18],
      'text-anchor': 'center',
      'text-offset': [0, 0.2],
      'text-max-width': 8,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(0, 0, 0, 0.9)',
      'text-halo-width': 1.4,
      'text-halo-blur': 0.4,
    },
  },
  {
    id: 'label-city',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 5,
    maxzoom: 14,
    filter: ['all', ['==', ['get', 'class'], 'city'], ['>', ['get', 'rank'], 3]],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 9, 14, 12, 17],
      'text-anchor': 'center',
      'text-offset': [0, 0.2],
      'text-max-width': 8,
    },
    paint: {
      'text-color': '#f7fbff',
      'text-halo-color': 'rgba(0, 0, 0, 0.88)',
      'text-halo-width': 1.25,
      'text-halo-blur': 0.35,
    },
  },
  {
    id: 'label-town',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 7,
    maxzoom: 15,
    filter: ['all', ['==', ['get', 'class'], 'town']],
    layout: {
      'text-field': NAME_RU,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 7, 10, 11, 14],
      'text-anchor': 'center',
      'text-offset': [0, 0.2],
      'text-max-width': 8,
    },
    paint: {
      'text-color': '#f2f7fb',
      'text-halo-color': 'rgba(0, 0, 0, 0.85)',
      'text-halo-width': 1.1,
      'text-halo-blur': 0.3,
    },
  },
];

const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    esri: {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: 'Imagery © Esri',
      maxzoom: 19,
    },
    openmaptiles: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
    },
  },
  layers: [
    {
      id: 'esri-satellite',
      type: 'raster',
      source: 'esri',
      minzoom: 0,
      maxzoom: 19,
      paint: {
        'raster-saturation': -0.05,
        'raster-contrast': 0.05,
      },
    },
    ...(LABEL_LAYERS as unknown as StyleSpecification['layers']),
  ],
};

const SOURCE_TEMP = 'weather-temperature-source';
const SOURCE_CLOUDS = 'weather-clouds-source';
const SOURCE_WIND = 'weather-wind-source';
const SOURCE_RADAR = 'weather-radar-source';
const SOURCE_NIGHT = 'weather-night-source';
const SOURCE_CITY_LIGHTS = 'weather-city-lights-source';

const LAYER_TEMP = 'weather-temperature';
const LAYER_CLOUDS = 'weather-clouds';
const LAYER_WIND_GLOW = 'weather-wind-glow';
const LAYER_WIND = 'weather-wind';
const LAYER_RADAR = 'weather-radar';
const LAYER_NIGHT = 'weather-night';
const LAYER_CITY_GLOW = 'weather-city-glow';
const LAYER_CITY_DOTS = 'weather-city-dots';

setWorkerUrl(maplibreWorkerUrl);

function firstLabelLayer(map: MapLibreMap): string | undefined {
  const layers = map.getStyle().layers ?? [];
  return layers.find((layer) => layer.type === 'symbol' && !layer.id.startsWith('weather-'))?.id;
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
      locate() {
        if (!('geolocation' in navigator)) {
          onErrorRef.current('Геолокация не поддерживается в этом браузере.');
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            pauseSpinUntilRef.current = Date.now() + 8000;
            mapRef.current?.flyTo({
              center: [lon, lat],
              zoom: Math.max(mapRef.current.getZoom(), 5),
              duration: 1800,
              essential: true,
            });
            onPickRef.current(lat, lon);
          },
          () => {
            onErrorRef.current('Не удалось определить местоположение. Разрешите доступ к геолокации.');
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
        );
      },
    }),
    [],
  );

  useEffect(() => {
    spinRef.current = layers.spin;
  }, [layers.spin]);

  /* -------------------------------------------------------------- */
  /*  Инициализация карты (спутник)                                 */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: SATELLITE_STYLE,
        center: [26, 24],
        zoom: 0.95,
        minZoom: 0.35,
        maxZoom: 19,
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
      onErrorRef.current('WebGL недоступен: браузер не смог создать 3D-глобус.');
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
      if (!/Failed to fetch|AbortError|404|tile/i.test(message)) {
        console.warn('[map]', message);
      }
    });

    const ensureWeatherLayers = () => {
      const beforeLabels = firstLabelLayer(map);

      const add = (layer: AddLayerObject) => {
        if (map.getLayer(layer.id)) return;
        if (beforeLabels && map.getLayer(beforeLabels)) {
          map.addLayer(layer, beforeLabels);
        } else {
          map.addLayer(layer);
        }
      };

      if (!map.getSource(SOURCE_TEMP)) {
        map.addSource(SOURCE_TEMP, { type: 'image', coordinates: OVERLAY_COORDINATES });
      }
      add({
        id: LAYER_TEMP,
        type: 'raster',
        source: SOURCE_TEMP,
        layout: { visibility: 'none' },
        paint: {
          'raster-opacity': 0.58,
          'raster-opacity-transition': { duration: 450 },
          'raster-fade-duration': 250,
          'raster-resampling': 'linear',
        },
      });

      if (!map.getSource(SOURCE_CLOUDS)) {
        map.addSource(SOURCE_CLOUDS, { type: 'image', coordinates: OVERLAY_COORDINATES });
      }
      add({
        id: LAYER_CLOUDS,
        type: 'raster',
        source: SOURCE_CLOUDS,
        layout: { visibility: 'none' },
        paint: {
          'raster-opacity': 0.62,
          'raster-opacity-transition': { duration: 450 },
          'raster-fade-duration': 250,
          'raster-resampling': 'linear',
        },
      });

      if (!map.getSource(SOURCE_WIND)) {
        map.addSource(SOURCE_WIND, {
          type: 'geojson',
          lineMetrics: true,
          data: { type: 'FeatureCollection', features: [] },
        });
      }
      add({
        id: LAYER_WIND_GLOW,
        type: 'line',
        source: SOURCE_WIND,
        layout: {
          visibility: 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': 'rgba(210, 235, 255, 0.35)',
          'line-width': ['interpolate', ['linear'], ['get', 'speed'], 0, 1.2, 5, 2.0, 12, 3.2, 25, 4.4],
          'line-blur': 1.6,
          'line-opacity': 0.45,
        },
      });
      add({
        id: LAYER_WIND,
        type: 'line',
        source: SOURCE_WIND,
        layout: {
          visibility: 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-gradient': [
            'interpolate', ['linear'], ['line-progress'],
            0, 'rgba(255,255,255,0)',
            0.2, 'rgba(255,255,255,0.08)',
            0.55, 'rgba(255,255,255,0.45)',
            1, 'rgba(255,255,255,0.95)',
          ],
          'line-width': ['interpolate', ['linear'], ['get', 'speed'], 0, 0.7, 5, 1.1, 12, 1.8, 25, 2.6],
          'line-opacity': 0.95,
          'line-blur': 0.1,
        },
      });

      if (!map.getSource(SOURCE_NIGHT)) {
        map.addSource(SOURCE_NIGHT, {
          type: 'image',
          url: renderNightOverlay(new Date()).toDataURL('image/png'),
          coordinates: OVERLAY_COORDINATES,
        });
      }
      add({
        id: LAYER_NIGHT,
        type: 'raster',
        source: SOURCE_NIGHT,
        layout: { visibility: 'none' },
        paint: {
          'raster-opacity': 1,
          'raster-opacity-transition': { duration: 600 },
          'raster-fade-duration': 200,
          'raster-resampling': 'linear',
        },
      });

      if (!map.getSource(SOURCE_CITY_LIGHTS)) {
        map.addSource(SOURCE_CITY_LIGHTS, {
          type: 'geojson',
          data: buildCityLights(CITY_LIGHTS, new Date()),
        });
      }
      add({
        id: LAYER_CITY_GLOW,
        type: 'circle',
        source: SOURCE_CITY_LIGHTS,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 1.4, 2, 2.6, 4, 4.2],
          'circle-color': '#ffcc66',
          'circle-opacity': ['*', ['get', 'intensity'], 0.35],
          'circle-blur': 1.1,
        },
      });
      add({
        id: LAYER_CITY_DOTS,
        type: 'circle',
        source: SOURCE_CITY_LIGHTS,
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 0.55, 2, 1.2, 4, 2.0],
          'circle-color': '#fff3bf',
          'circle-opacity': ['*', ['get', 'intensity'], 0.98],
          'circle-blur': 0.15,
        },
      });
    };

    map.on('style.load', () => {
      map.setProjection({ type: 'globe' });
      try {
        map.setSky({
          'sky-color': '#061226',
          'horizon-color': '#1a3a5c',
          'atmosphere-blend': 1,
          'sky-horizon-blend': 0.8,
        });
      } catch { /* ignore */ }

      ensureWeatherLayers();
      tempCacheRef.current = null;
      cloudCacheRef.current = null;
      setStyleReady(false);
      requestAnimationFrame(() => setStyleReady(true));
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
  /*  Управление слоями                                             */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const set = (id: string, visible: boolean) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    };
    set(LAYER_TEMP, layers.temperature);
    set(LAYER_CLOUDS, layers.clouds);
    set(LAYER_WIND_GLOW, layers.wind);
    set(LAYER_WIND, layers.wind);
    set(LAYER_RADAR, layers.radar);
    set(LAYER_NIGHT, layers.night);
    set(LAYER_CITY_GLOW, layers.night);
    set(LAYER_CITY_DOTS, layers.night);
  }, [layers, styleReady]);

  /* -------------------------------------------------------------- */
  /*  Температура и облачность                                      */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !grid) return;
    if (tempCacheRef.current === grid.generatedAt) return;
    const canvas = renderTemperatureOverlay(grid);
    const source = map.getSource(SOURCE_TEMP) as ImageSource | undefined;
    if (source) {
      source.updateImage({ image: canvas, coordinates: OVERLAY_COORDINATES });
      tempCacheRef.current = grid.generatedAt;
    }
  }, [grid, styleReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !grid || !layers.clouds) return;
    if (cloudCacheRef.current === grid.generatedAt) return;
    const canvas = renderCloudOverlay(grid);
    const source = map.getSource(SOURCE_CLOUDS) as ImageSource | undefined;
    if (source) {
      source.updateImage({ image: canvas, coordinates: OVERLAY_COORDINATES });
      cloudCacheRef.current = grid.generatedAt;
    }
  }, [grid, styleReady, layers.clouds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady || !grid) return;

    let timer = 0;
    const start = performance.now();

    const update = () => {
      const m = mapRef.current;
      if (!m || document.hidden) return;
      const source = m.getSource(SOURCE_WIND) as GeoJSONSource | undefined;
      if (!source) return;

      const mobile = m.getContainer().clientWidth < 700 || window.matchMedia('(pointer: coarse)').matches;
      const zoom = m.getZoom();
      // Lower density on phones/small screens for smooth animation.
      const density = mobile ? (zoom < 1.5 ? 4 : zoom < 3 ? 3 : 2) : (zoom < 1.8 ? 2 : 1);
      const phase = (performance.now() - start) / 900;

      source.setData(
        buildWindFlow(grid, phase, {
          rowStep: density,
          colStep: density,
          minSpeed: mobile ? 1.2 : 0.8,
        }),
      );
    };

    update();
    if (layers.wind) {
      const mobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
      timer = window.setInterval(update, mobile ? 260 : 140);
    }
    return () => window.clearInterval(timer);
  }, [grid, styleReady, layers.wind]);

  /* -------------------------------------------------------------- */
  /*  Радар                                                         */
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
        'raster-opacity': 0.82,
        'raster-opacity-transition': { duration: 300 },
        'raster-fade-duration': 0,
      },
    };

    const before = firstLabelLayer(map);
    if (before && map.getLayer(before)) map.addLayer(layer, before);
    else map.addLayer(layer);
  }, [radar, radarIndex, styleReady, layers.radar]);

  /* -------------------------------------------------------------- */
  /*  День / ночь + огни городов                                    */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const updateNight = () => {
      const now = new Date();
      const nightSource = map.getSource(SOURCE_NIGHT) as ImageSource | undefined;
      if (nightSource) {
        nightSource.updateImage({
          image: renderNightOverlay(now),
          coordinates: OVERLAY_COORDINATES,
        });
      }
      const citiesSource = map.getSource(SOURCE_CITY_LIGHTS) as GeoJSONSource | undefined;
      if (citiesSource) {
        citiesSource.setData(buildCityLights(CITY_LIGHTS, now));
      }
    };

    updateNight();
    const timer = window.setInterval(updateNight, 60_000);
    return () => window.clearInterval(timer);
  }, [styleReady, layers.night]);

  /* -------------------------------------------------------------- */
  /*  Маркер выбранной точки                                        */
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
  }, [selected, shouldFly, styleReady]);

  /* -------------------------------------------------------------- */
  /*  Автовращение глобуса                                          */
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
        aria-label="Интерактивный 3D-глобус со спутниковой картой и погодой. Нажмите на точку, чтобы увидеть прогноз."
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
