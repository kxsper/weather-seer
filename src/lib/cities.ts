import type { SelectedPlace } from '../types';

export interface City extends SelectedPlace {
  short: string;
}

export const CITIES: City[] = [
  { name: 'Москва', short: 'Москва', detail: 'Россия', country: 'Россия', countryCode: 'RU', lat: 55.7558, lon: 37.6173 },
  { name: 'Санкт-Петербург', short: 'Питер', detail: 'Россия', country: 'Россия', countryCode: 'RU', lat: 59.9343, lon: 30.3351 },
  { name: 'Лондон', short: 'Лондон', detail: 'Великобритания', country: 'Великобритания', countryCode: 'GB', lat: 51.5074, lon: -0.1278 },
  { name: 'Нью-Йорк', short: 'Нью-Йорк', detail: 'США', country: 'США', countryCode: 'US', lat: 40.7128, lon: -74.006 },
  { name: 'Токио', short: 'Токио', detail: 'Япония', country: 'Япония', countryCode: 'JP', lat: 35.6762, lon: 139.6503 },
  { name: 'Дубай', short: 'Дубай', detail: 'ОАЭ', country: 'ОАЭ', countryCode: 'AE', lat: 25.2048, lon: 55.2708 },
  { name: 'Рио-де-Жанейро', short: 'Рио', detail: 'Бразилия', country: 'Бразилия', countryCode: 'BR', lat: -22.9068, lon: -43.1729 },
  { name: 'Сидней', short: 'Сидней', detail: 'Австралия', country: 'Австралия', countryCode: 'AU', lat: -33.8688, lon: 151.2093 },
  { name: 'Рейкьявик', short: 'Рейкьявик', detail: 'Исландия', country: 'Исландия', countryCode: 'IS', lat: 64.1466, lon: -21.9426 },
  { name: 'Кейптаун', short: 'Кейптаун', detail: 'ЮАР', country: 'ЮАР', countryCode: 'ZA', lat: -33.9249, lon: 18.4241 },
];

export const DEFAULT_CITY = CITIES[0];
