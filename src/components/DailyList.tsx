import type { Forecast } from '../types';
import { dayLabel, fmtDayMonth, fmtTemp, fmtWind } from '../lib/weather';
import { weekRange } from '../lib/forecast';
import { WeatherIcon } from './WeatherIcon';

interface DailyListProps {
  forecast: Forecast;
}

export function DailyList({ forecast }: DailyListProps) {
  const { daily } = forecast;
  const range = weekRange(forecast);
  const span = Math.max(range.max - range.min, 1);

  return (
    <div className="daily">
      {daily.time.slice(0, 7).map((date, index) => {
        const min = daily.temperature_2m_min[index];
        const max = daily.temperature_2m_max[index];
        const code = daily.weather_code[index];
        const probability = daily.precipitation_probability_max[index] ?? 0;
        const left = 4 + ((min - range.min) / span) * 88;
        const width = Math.max(6, ((max - min) / span) * 88);

        return (
          <div className={`day ${index === 0 ? 'is-today' : ''}`} key={date}>
            <div className="day__date">
              <span className="day__name">{dayLabel(date, index)}</span>
              <span className="day__sub">{fmtDayMonth(date)}</span>
            </div>

            <div className="day__icon">
              <WeatherIcon code={code} isDay size={34} />
            </div>

            <div className="day__precip">
              {probability >= 5 ? (
                <>
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true">
                    <path d="M12 2.8s6.3 7 6.3 11a6.3 6.3 0 1 1-12.6 0c0-4 6.3-11 6.3-11Z" />
                  </svg>
                  <span>{Math.round(probability)}%</span>
                </>
              ) : (
                <span className="day__precip-empty">—</span>
              )}
            </div>

            <div className="day__temps">
              <span className="day__min">{fmtTemp(min)}</span>
              <span className="day__bar" aria-hidden="true">
                <span
                  className="day__bar-fill"
                  style={{ left: `${left}%`, width: `${Math.min(width, 96 - left)}%` }}
                />
              </span>
              <span className="day__max">{fmtTemp(max)}</span>
            </div>

            <div className="day__wind" title="Максимальный ветер">
              {fmtWind(daily.wind_speed_10m_max[index])}
            </div>
          </div>
        );
      })}

      <p className="daily__note">
        Диапазон температур показан относительно всей недели. Наведите на глобус, чтобы узнать
        погоду в любой точке планеты.
      </p>
    </div>
  );
}
