import { useState } from 'react';
import type { Forecast, SelectedPlace } from '../types';
import { fmtClock, formatCoords, flagEmoji, weatherLabel } from '../lib/weather';
import { formatFetched } from '../lib/forecast';
import { CurrentView } from './CurrentView';
import { HourlyChart } from './HourlyChart';
import { DailyList } from './DailyList';

export type ForecastStatus = 'loading' | 'ready' | 'error';

interface WeatherPanelProps {
  place: SelectedPlace;
  forecast: Forecast | null;
  status: ForecastStatus;
  error: string;
  onRetry: () => void;
  onShare: () => void;
  onClose: () => void;
}

type Tab = 'current' | 'hourly' | 'daily';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'current', label: 'Сейчас' },
  { id: 'hourly', label: '48 часов' },
  { id: 'daily', label: '7 дней' },
];

export function WeatherPanel({ place, forecast, status, error, onRetry, onShare, onClose }: WeatherPanelProps) {
  const [tab, setTab] = useState<Tab>('current');
  const flag = flagEmoji(place.countryCode);
  const detail = place.detail || place.country || '';
  const localTime = forecast ? fmtClock(forecast.current.time) : null;
  const timezone = forecast
    ? forecast.timezone_abbreviation || `${forecast.utc_offset_seconds >= 0 ? '+' : '−'}${Math.abs(forecast.utc_offset_seconds / 3600)}`
    : null;

  const showSkeleton = !forecast && status === 'loading';
  const showError = !forecast && status === 'error';

  return (
    <section className="weather-panel" aria-label={`Погода: ${place.name}`}>
      <header className="weather-panel__header">
        <div className="weather-panel__eyebrow">
          <span className="weather-panel__eyebrow-dot" aria-hidden="true" />
          Погода сейчас
          {status === 'loading' && forecast && <span className="weather-panel__updating">обновляем…</span>}
        </div>

        <div className="weather-panel__top">
          <div className="weather-panel__place">
            <h1 className="weather-panel__title">
              {flag && <span className="weather-panel__flag">{flag}</span>}
              {place.name}
            </h1>
            {detail && <p className="weather-panel__detail">{detail}</p>}
          </div>
          <div className="weather-panel__actions">
            <button
              type="button"
              className="icon-button"
              onClick={onShare}
              title="Скопировать ссылку на это место"
              aria-label="Скопировать ссылку"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9.5 14.5 14.5 9.5" />
                <path d="M11 7.5 13 5.5a3.5 3.5 0 0 1 5 5l-2 2" />
                <path d="M13 16.5 11 18.5a3.5 3.5 0 0 1-5-5l2-2" />
              </svg>
            </button>
            <button
              type="button"
              className={`icon-button ${status === 'loading' ? 'is-spinning' : ''}`}
              onClick={onRetry}
              title="Обновить прогноз"
              aria-label="Обновить прогноз"
              disabled={status === 'loading'}
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 11.5A8 8 0 1 0 18.6 16" />
                <path d="M20 4.5V11h-6.5" />
              </svg>
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              title="Скрыть панель погоды"
              aria-label="Скрыть панель погоды"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>

        <div className="weather-panel__meta">
          <span className="meta-chip">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 7.5V12l3 2" />
            </svg>
            {localTime ?? '—'} {timezone ? `· ${timezone}` : ''}
          </span>
          <span className="meta-chip meta-chip--muted">{formatCoords(place.lat, place.lon)}</span>
        </div>

        <div className="tabs" role="tablist" aria-label="Разделы прогноза">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="weather-panel__body">
        {showSkeleton && <Skeleton />}

        {showError && (
          <div className="panel-error">
            <span className="panel-error__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 18h9.5a3.5 3.5 0 0 0 .5-6.96A5.5 5.5 0 0 0 6.4 10.4 3.9 3.9 0 0 0 7 18Z" />
                <path d="m9.5 20 5 5M14.5 20l-5 5" />
              </svg>
            </span>
            <h3>Прогноз недоступен</h3>
            <p>{error || 'Не удалось получить данные. Попробуйте ещё раз.'}</p>
            <button type="button" className="button" onClick={onRetry}>
              Повторить
            </button>
          </div>
        )}

        {forecast && status === 'error' && (
          <div className="panel-warning">
            <span>Не удалось обновить данные — показан последний прогноз.</span>
            <button type="button" onClick={onRetry}>
              Обновить
            </button>
          </div>
        )}

        {forecast && (
          <div className="panel-content" key={`${place.lat}-${place.lon}-${tab}`}>
            {tab === 'current' && <CurrentView forecast={forecast} />}
            {tab === 'hourly' && <HourlyChart forecast={forecast} />}
            {tab === 'daily' && <DailyList forecast={forecast} />}
          </div>
        )}
      </div>

      {forecast && (
        <footer className="weather-panel__footer">
          <span>
            {weatherLabel(forecast.current.weather_code)} · модель Open-Meteo
          </span>
          <span className="weather-panel__updated">
            обновлено {formatFetched(forecast.fetchedAt, forecast.timezone)}
          </span>
        </footer>
      )}

      {!forecast && status === 'loading' && (
        <footer className="weather-panel__footer">
          <span>Загружаем прогноз…</span>
          <span>Open-Meteo</span>
        </footer>
      )}
    </section>
  );
}

function Skeleton() {
  return (
    <div className="skeleton" aria-hidden="true">
      <div className="skeleton__hero">
        <div className="skeleton__circle" />
        <div className="skeleton__lines">
          <div className="skeleton__line is-giant" />
          <div className="skeleton__line is-medium" />
          <div className="skeleton__line is-small" />
        </div>
      </div>
      <div className="skeleton__grid">
        {Array.from({ length: 6 }).map((_, index) => (
          <div className="skeleton__cell" key={index} />
        ))}
      </div>
      <div className="skeleton__line is-block" />
    </div>
  );
}
