export interface CurrentWeather {
  time: string;
  interval: number;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  is_day: number;
  precipitation: number;
  rain: number;
  showers: number;
  snowfall: number;
  weather_code: number;
  cloud_cover: number;
  pressure_msl: number;
  surface_pressure: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  wind_gusts_10m: number;
  visibility: number;
}

export interface HourlyWeather {
  time: string[];
  temperature_2m: number[];
  apparent_temperature: number[];
  precipitation_probability: number[];
  precipitation: number[];
  weather_code: number[];
  wind_speed_10m: number[];
  wind_direction_10m: number[];
  cloud_cover: number[];
  relative_humidity_2m: number[];
  is_day: number[];
  uv_index: number[];
}

export interface DailyWeather {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  apparent_temperature_max: number[];
  apparent_temperature_min: number[];
  sunrise: string[];
  sunset: string[];
  daylight_duration: number[];
  precipitation_sum: number[];
  precipitation_probability_max: number[];
  wind_speed_10m_max: number[];
  wind_gusts_10m_max: number[];
  uv_index_max: number[];
}

export interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  timezone_abbreviation: string;
  utc_offset_seconds: number;
  elevation: number;
  current: CurrentWeather;
  hourly: HourlyWeather;
  daily: DailyWeather;
  current_units: Record<string, string>;
  fetchedAt: string;
}

export interface GridData {
  lat0: number;
  lon0: number;
  latStep: number;
  lonStep: number;
  nlat: number;
  nlon: number;
  values: {
    t: Array<number | null>;
    c: Array<number | null>;
    ws: Array<number | null>;
    wd: Array<number | null>;
  };
  generatedAt: string;
  provider: string;
}

export interface RadarFrame {
  time: number;
  path: string;
  kind: 'past' | 'nowcast';
}

export interface RadarData {
  host: string;
  generated: number;
  frames: RadarFrame[];
  satellite: Array<{ time: number; path: string }>;
}

export interface GeoResult {
  id?: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  countryCode?: string;
  admin1?: string;
  admin2?: string;
  population?: number;
  timezone?: string;
}

export interface SelectedPlace {
  lat: number;
  lon: number;
  name: string;
  detail?: string;
  country?: string;
  countryCode?: string;
}

export interface LayerState {
  radar: boolean;
  temperature: boolean;
  clouds: boolean;
  wind: boolean;
  terrain: boolean;
  spin: boolean;
}

export type MapLayerKey = Exclude<keyof LayerState, 'spin'>;
