export type IconKind =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'overcast'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'showers'
  | 'sleet'
  | 'snow'
  | 'heavy-snow'
  | 'thunder';

interface CodeInfo {
  label: string;
  icon: IconKind;
}

const CODES: Record<number, CodeInfo> = {
  0: { label: 'Ясно', icon: 'clear' },
  1: { label: 'Преимущественно ясно', icon: 'clear' },
  2: { label: 'Переменная облачность', icon: 'partly' },
  3: { label: 'Пасмурно', icon: 'overcast' },
  45: { label: 'Туман', icon: 'fog' },
  48: { label: 'Изморозь', icon: 'fog' },
  51: { label: 'Слабая морось', icon: 'drizzle' },
  53: { label: 'Морось', icon: 'drizzle' },
  55: { label: 'Сильная морось', icon: 'drizzle' },
  56: { label: 'Ледяная морось', icon: 'sleet' },
  57: { label: 'Сильная ледяная морось', icon: 'sleet' },
  61: { label: 'Небольшой дождь', icon: 'rain' },
  63: { label: 'Дождь', icon: 'rain' },
  65: { label: 'Сильный дождь', icon: 'heavy-rain' },
  66: { label: 'Ледяной дождь', icon: 'sleet' },
  67: { label: 'Сильный ледяной дождь', icon: 'sleet' },
  71: { label: 'Небольшой снег', icon: 'snow' },
  73: { label: 'Снег', icon: 'snow' },
  75: { label: 'Сильный снег', icon: 'heavy-snow' },
  77: { label: 'Снежные зёрна', icon: 'snow' },
  80: { label: 'Небольшие ливни', icon: 'showers' },
  81: { label: 'Ливни', icon: 'showers' },
  82: { label: 'Сильные ливни', icon: 'heavy-rain' },
  85: { label: 'Снегопады', icon: 'snow' },
  86: { label: 'Сильные снегопады', icon: 'heavy-snow' },
  95: { label: 'Гроза', icon: 'thunder' },
  96: { label: 'Гроза с градом', icon: 'thunder' },
  99: { label: 'Сильная гроза с градом', icon: 'thunder' },
};

export function weatherLabel(code: number): string {
  return CODES[code]?.label ?? 'Переменная облачность';
}

export function weatherIcon(code: number): IconKind {
  return CODES[code]?.icon ?? 'cloudy';
}

const COMPASS = [
  'С',
  'ССВ',
  'СВ',
  'ВСВ',
  'В',
  'ВЮВ',
  'ЮВ',
  'ЮЮВ',
  'Ю',
  'ЮЮЗ',
  'ЮЗ',
  'ЗЮЗ',
  'З',
  'ЗСЗ',
  'СЗ',
  'ССЗ',
];

export function windDirection(degrees: number): string {
  if (!Number.isFinite(degrees)) return '—';
  const index = Math.round(normalizeDegrees(degrees) / 22.5) % 16;
  return COMPASS[index];
}

/** Направление, куда дует ветер (для стрелки). */
export function windBearing(degrees: number): number {
  return (normalizeDegrees(degrees) + 180) % 360;
}

export function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

export function beaufort(ms: number): string {
  const scale = [0, 0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  let force = 0;
  for (let i = scale.length - 1; i >= 0; i -= 1) {
    if (ms >= scale[i]) {
      force = i;
      break;
    }
  }
  const names = [
    'Штиль',
    'Тихий',
    'Лёгкий',
    'Слабый',
    'Умеренный',
    'Свежий',
    'Сильный',
    'Крепкий',
    'Очень крепкий',
    'Шторм',
    'Сильный шторм',
    'Жестокий шторм',
    'Ураган',
  ];
  return `${names[force]} ветер`;
}

export function uvLabel(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value < 3) return 'Низкий';
  if (value < 6) return 'Умеренный';
  if (value < 8) return 'Высокий';
  if (value < 11) return 'Очень высокий';
  return 'Экстремальный';
}

const numberFormat = (digits: number): Intl.NumberFormat =>
  new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export function fmtNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return numberFormat(digits).format(value);
}

export function fmtTemp(value: number | null | undefined, withUnit = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  const text = `${rounded < 0 ? '−' : ''}${Math.abs(rounded)}°`;
  return withUnit ? `${text}C` : text;
}

export function fmtWind(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  return `${fmtNumber(ms, 1)} м/с`;
}

export function fmtPressure(hpa: number | null | undefined): string {
  if (hpa === null || hpa === undefined || !Number.isFinite(hpa)) return '—';
  return `${Math.round(hpa * 0.750061683)} мм`;
}

export function fmtVisibility(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || !Number.isFinite(meters)) return '—';
  if (meters >= 10_000) return '10+ км';
  if (meters >= 1000) return `${fmtNumber(meters / 1000, 1)} км`;
  return `${Math.round(meters)} м`;
}

export function fmtPrecip(mm: number | null | undefined): string {
  if (mm === null || mm === undefined || !Number.isFinite(mm)) return '—';
  if (mm === 0) return '0 мм';
  if (mm < 1) return `${fmtNumber(mm, 1)} мм`;
  return `${fmtNumber(mm, 0)} мм`;
}

export function fmtClock(iso: string): string {
  return iso.length >= 16 ? iso.slice(11, 16) : '—';
}

export function fmtWeekday(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(date);
}

export function fmtDayMonth(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(date);
}

export function dayLabel(iso: string, index: number): string {
  if (index === 0) return 'Сегодня';
  if (index === 1) return 'Завтра';
  return fmtWeekday(iso);
}

export function timeInZone(unixSeconds: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(unixSeconds * 1000));
  } catch {
    const date = new Date(unixSeconds * 1000);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatCoords(lat: number, lon: number): string {
  const latText = `${fmtNumber(Math.abs(lat), 2)}° ${lat >= 0 ? 'с.ш.' : 'ю.ш.'}`;
  const lonText = `${fmtNumber(Math.abs(lon), 2)}° ${lon >= 0 ? 'в.д.' : 'з.д.'}`;
  return `${latText} · ${lonText}`;
}

export function flagEmoji(countryCode?: string): string {
  if (!countryCode || countryCode.length !== 2) return '';
  const code = countryCode.toUpperCase();
  const base = 127397;
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((char) => char.charCodeAt(0) + base));
}
