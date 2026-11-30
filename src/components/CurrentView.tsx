import type { Forecast } from '../types';
import {
  beaufort,
  fmtClock,
  fmtNumber,
  fmtPrecip,
  fmtPressure,
  fmtTemp,
  fmtVisibility,
  fmtWind,
  uvLabel,
  weatherLabel,
  windDirection,
} from '../lib/weather';
import { daylightText, sunPosition, uvNow } from '../lib/forecast';
import { WeatherIcon } from './WeatherIcon';

interface CurrentViewProps {
  forecast: Forecast;
}

export function CurrentView({ forecast }: CurrentViewProps) {
  const { current, daily } = forecast;
  const isDay = current.is_day === 1;
  const sun = sunPosition(forecast);
  const uv = uvNow(forecast);

  const metrics: Array<{ key: string; label: string; value: string; sub: string }> = [
    {
      key: 'wind',
      label: 'Ветер',
      value: fmtWind(current.wind_speed_10m),
      sub: `${windDirection(current.wind_direction_10m)} · ${beaufort(current.wind_speed_10m).toLowerCase()}`,
    },
    {
      key: 'gust',
      label: 'Порывы',
      value: fmtWind(current.wind_gusts_10m),
      sub: 'максимум за час',
    },
    {
      key: 'humidity',
      label: 'Влажность',
      value: `${fmtNumber(current.relative_humidity_2m)}%`,
      sub: isDay ? 'днём' : 'ночью',
    },
    {
      key: 'pressure',
      label: 'Давление',
      value: fmtPressure(current.pressure_msl),
      sub: 'ртутного столба',
    },
    {
      key: 'clouds',
      label: 'Облачность',
      value: `${fmtNumber(current.cloud_cover)}%`,
      sub: current.cloud_cover > 70 ? 'пасмурно' : current.cloud_cover > 30 ? 'переменно' : 'ясно',
    },
    {
      key: 'precip',
      label: 'Осадки',
      value: fmtPrecip(current.precipitation),
      sub: 'за 15 минут',
    },
    {
      key: 'visibility',
      label: 'Видимость',
      value: fmtVisibility(current.visibility),
      sub: 'горизонтальная',
    },
    {
      key: 'uv',
      label: 'УФ-индекс',
      value: fmtNumber(uv, 1),
      sub: uvLabel(uv).toLowerCase(),
    },
  ];

  return (
    <div className="current">
      <div className={`current__hero ${isDay ? 'is-day' : 'is-night'}`}>
        <div className="current__glow" aria-hidden="true" />
        <div className="current__icon">
          <WeatherIcon code={current.weather_code} isDay={isDay} size={96} />
        </div>
        <div className="current__main">
          <div className="current__temp" aria-label={`Температура ${fmtTemp(current.temperature_2m, true)}`}>
            {fmtTemp(current.temperature_2m)}
          </div>
          <div className="current__condition">{weatherLabel(current.weather_code)}</div>
          <div className="current__feels">
            Ощущается как <strong>{fmtTemp(current.apparent_temperature)}</strong>
          </div>
          <div className="current__range">
            <span className="current__range-up">Днём {fmtTemp(daily.temperature_2m_max[0])}</span>
            <span className="current__range-dot" aria-hidden="true" />
            <span>Ночью {fmtTemp(daily.temperature_2m_min[0])}</span>
          </div>
        </div>
      </div>

      <div className="metrics">
        {metrics.map((metric) => (
          <div className="metric" key={metric.key}>
            <div className="metric__head">
              <span className="metric__icon" aria-hidden="true">
                <MetricIcon kind={metric.key} />
              </span>
              <span className="metric__label">{metric.label}</span>
            </div>
            <div className="metric__value">{metric.value}</div>
            <div className="metric__sub">{metric.sub}</div>
          </div>
        ))}
      </div>

      <div className="sun-card">
        <div className="sun-card__header">
          <div className="sun-card__time">
            <span className="sun-card__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                <path d="M12 4v3M12 17v3M4 12h3M17 12h3" />
                <path d="M6.8 6.8 8.6 8.6M15.4 15.4l1.8 1.8M17.2 6.8l-1.8 1.8M8.6 15.4l-1.8 1.8" />
                <circle cx="12" cy="12" r="3.2" />
                <path d="M3 20h18" />
              </svg>
            </span>
            <div>
              <div className="sun-card__value">{fmtClock(sun.sunrise)}</div>
              <div className="sun-card__label">восход</div>
            </div>
          </div>
          <div className="sun-card__center">
            <div className="sun-card__daylight">{daylightText(sun.daylight)}</div>
            <div className="sun-card__label">световой день</div>
          </div>
          <div className="sun-card__time is-right">
            <div>
              <div className="sun-card__value">{fmtClock(sun.sunset)}</div>
              <div className="sun-card__label">закат</div>
            </div>
            <span className="sun-card__icon is-set" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                <path d="M12 4v3M5 11H2M22 11h-3M6.8 6.8 8.6 8.6M17.2 6.8l-1.8 1.8" />
                <circle cx="12" cy="13" r="3.2" />
                <path d="M3 20h18M8 20l2-2M16 20l-2-2" />
              </svg>
            </span>
          </div>
        </div>

        <div className="sun-card__arc">
          <SunArc progress={sun.progress} />
          {sun.polar && (
            <span className="sun-card__polar">
              {sun.polar === 'day' ? 'Полярный день' : 'Полярная ночь'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function SunArc({ progress }: { progress: number | null }) {
  const value = progress ?? 0;
  const angle = Math.PI * (1 - value);
  const x = 100 + 82 * Math.cos(angle);
  const y = 68 - 82 * Math.sin(angle);
  const arc = 'M18 68 A82 82 0 0 1 182 68';

  return (
    <svg viewBox="0 0 200 78" className="sun-arc" aria-hidden="true">
      <defs>
        <linearGradient id="sun-arc-grad" x1="18" y1="68" x2="182" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="0.5" stopColor="#93C5FD" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
      </defs>
      <path d={arc} fill="none" stroke="rgba(148, 163, 184, 0.28)" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" />
      {progress !== null && (
        <>
          <path
            d={arc}
            fill="none"
            stroke="url(#sun-arc-grad)"
            strokeWidth="2.6"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${value} 1`}
          />
          <circle cx={x} cy={y} r="11" fill="#FBBF24" opacity="0.18" />
          <circle cx={x} cy={y} r="4.6" fill="#FFE08A" />
        </>
      )}
      <line x1="18" y1="68" x2="182" y2="68" stroke="rgba(148, 163, 184, 0.18)" strokeWidth="1" />
    </svg>
  );
}

function MetricIcon({ kind }: { kind: string }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (kind) {
    case 'wind':
      return (
        <svg {...common}>
          <path d="M3 8h9.5a2.8 2.8 0 1 0-2.8-2.8" />
          <path d="M3 12h13a2.8 2.8 0 1 1-2.8 2.8" />
          <path d="M3 16h6" />
        </svg>
      );
    case 'gust':
      return (
        <svg {...common}>
          <path d="M3 9h8a2.5 2.5 0 1 0-2.5-2.5" />
          <path d="M3 13h12a2.5 2.5 0 1 1-2.5 2.5" />
          <path d="M3 17h5M17 7h4M19 4l3 3-3 3" />
        </svg>
      );
    case 'humidity':
      return (
        <svg {...common}>
          <path d="M12 3.5s6 6.3 6 10.3a6 6 0 1 1-12 0c0-4 6-10.3 6-10.3Z" />
          <path d="M9.5 14.6a2.6 2.6 0 0 0 2.4 2.4" />
        </svg>
      );
    case 'pressure':
      return (
        <svg {...common}>
          <path d="M4.5 17.5a8 8 0 1 1 15 0" />
          <path d="M12 17.5 16 10" />
          <circle cx="12" cy="17.5" r="1.2" fill="currentColor" stroke="none" />
          <path d="M7 20h10" />
        </svg>
      );
    case 'clouds':
      return (
        <svg {...common}>
          <path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18Z" />
        </svg>
      );
    case 'precip':
      return (
        <svg {...common}>
          <path d="M7 15h9.5a3.5 3.5 0 0 0 .5-6.96A5.5 5.5 0 0 0 6.4 7.4 3.9 3.9 0 0 0 7 15Z" />
          <path d="M9 18.5v2M13 18v2.5M17 18.5v1.5" />
        </svg>
      );
    case 'visibility':
      return (
        <svg {...common}>
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      );
    case 'uv':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
        </svg>
      );
    default:
      return null;
  }
}
