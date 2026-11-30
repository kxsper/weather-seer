import type { LayerState, MapLayerKey, SelectedPlace } from '../types';
import { CITIES } from '../lib/cities';

interface LayerDefinition {
  key: MapLayerKey;
  title: string;
  hint: string;
  accent: string;
}

const LAYERS: LayerDefinition[] = [
  {
    key: 'temperature',
    title: 'Температура',
    hint: 'Тепловая карта мира',
    accent: 'temp',
  },
  {
    key: 'radar',
    title: 'Радар осадков',
    hint: '2 часа + прогноз 30 минут',
    accent: 'radar',
  },
  {
    key: 'clouds',
    title: 'Облачность',
    hint: 'Спутниковая оценка',
    accent: 'clouds',
  },
  {
    key: 'wind',
    title: 'Ветер',
    hint: 'Направление и скорость',
    accent: 'wind',
  },
  {
    key: 'terrain',
    title: 'Рельеф 3D',
    hint: 'Горы и впадины',
    accent: 'terrain',
  },
];

interface LayerPanelProps {
  layers: LayerState;
  onToggle: (key: MapLayerKey) => void;
  onCity: (place: SelectedPlace) => void;
  radarAvailable: boolean;
  gridAvailable: boolean;
  open: boolean;
  onClose: () => void;
}

export function LayerPanel({
  layers,
  onToggle,
  onCity,
  radarAvailable,
  gridAvailable,
  open,
  onClose,
}: LayerPanelProps) {
  const activeCount = LAYERS.filter((layer) => layers[layer.key]).length;

  return (
    <aside className={`dock ${open ? 'is-open' : ''}`} aria-label="Слои карты и города">
      <section className="card layers">
        <header className="card__header">
          <div>
            <h2 className="card__title">Слои погоды</h2>
            <p className="card__subtitle">{activeCount} из {LAYERS.length} включено</p>
          </div>
          <button type="button" className="icon-button dock__close" onClick={onClose} aria-label="Закрыть панель слоёв">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="layer-list">
          {LAYERS.map((layer) => {
            const disabled =
              (layer.key === 'radar' && !radarAvailable) ||
              ((layer.key === 'wind' || layer.key === 'temperature' || layer.key === 'clouds') && !gridAvailable);
            return (
              <button
                key={layer.key}
                type="button"
                role="switch"
                aria-checked={layers[layer.key]}
                disabled={disabled}
                className={`layer-row accent-${layer.accent} ${layers[layer.key] ? 'is-on' : ''}`}
                onClick={() => onToggle(layer.key)}
                title={disabled ? 'Данные временно недоступны' : undefined}
              >
                <span className="layer-row__icon" aria-hidden="true">
                  <LayerIcon kind={layer.key} />
                </span>
                <span className="layer-row__text">
                  <span className="layer-row__title">{layer.title}</span>
                  <span className="layer-row__hint">
                    {disabled && layer.key === 'radar'
                      ? 'Радар временно недоступен'
                      : disabled
                        ? 'Нет данных, повторим позже'
                        : layer.hint}
                  </span>
                </span>
                <span className="switch" aria-hidden="true">
                  <span className="switch__thumb" />
                </span>
              </button>
            );
          })}
        </div>

        <Legend layers={layers} />
      </section>

      <section className="card cities">
        <header className="card__header">
          <div>
            <h2 className="card__title">Куда посмотреть?</h2>
            <p className="card__subtitle">Быстрый переход по городам</p>
          </div>
          <span className="card__glyph" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s6.5-5.7 6.5-10.4a6.5 6.5 0 1 0-13 0C5.5 15.3 12 21 12 21Z" />
              <circle cx="12" cy="10.4" r="2.4" />
            </svg>
          </span>
        </header>
        <div className="city-chips">
          {CITIES.map((city) => (
            <button key={city.name} type="button" className="city-chip" onClick={() => onCity(city)}>
              {city.short}
            </button>
          ))}
        </div>
      </section>

      <p className="dock__note">
        Кликните по глобусу, чтобы узнать погоду в любой точке. Данные обновляются автоматически.
      </p>
    </aside>
  );
}

function LayerIcon({ kind }: { kind: MapLayerKey }) {
  if (kind === 'temperature') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M10 13.8V5.5a2 2 0 1 1 4 0v8.3a4 4 0 1 1-4 0Z" />
        <path d="M12 9v6.5" />
      </svg>
    );
  }
  if (kind === 'radar') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M12 19.5a7.5 7.5 0 1 1 7.5-7.5" />
        <path d="M12 16a4 4 0 1 1 4-4" />
        <path d="m12 12 6.4-6.4" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === 'clouds') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18Z" />
      </svg>
    );
  }
  if (kind === 'wind') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M3 8h9.5a2.8 2.8 0 1 0-2.8-2.8" />
        <path d="M3 12h13a2.8 2.8 0 1 1-2.8 2.8" />
        <path d="M3 16h6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="m2.5 19 6.2-10 3.6 5.4 2.2-3.2 7 7.8H2.5Z" />
      <path d="m7.6 11.6 1.5 1.9 1.2-1.1" />
    </svg>
  );
}

function Legend({ layers }: { layers: LayerState }) {
  const items: Array<{ key: string; label: string; gradient: string; left: string; right: string }> = [];

  if (layers.temperature) {
    items.push({
      key: 'temp',
      label: 'Температура',
      gradient:
        'linear-gradient(90deg, #4338ca 0%, #0ea5e9 24%, #2dd4bf 40%, #84cc16 54%, #facc15 68%, #fb923c 80%, #ef4444 92%, #581c87 100%)',
      left: '−45°',
      right: '+45°',
    });
  }
  if (layers.radar) {
    items.push({
      key: 'radar',
      label: 'Интенсивность осадков',
      gradient: 'linear-gradient(90deg, rgba(59,130,246,.55), #22c55e 45%, #eab308 72%, #ef4444 100%)',
      left: 'слабые',
      right: 'сильные',
    });
  }
  if (layers.wind) {
    items.push({
      key: 'wind',
      label: 'Скорость ветра',
      gradient: 'linear-gradient(90deg, #94c5ff, #a78bfa 45%, #f472b6 72%, #fb923c 100%)',
      left: '0 м/с',
      right: '20+ м/с',
    });
  }
  if (layers.clouds) {
    items.push({
      key: 'clouds',
      label: 'Облачность',
      gradient: 'linear-gradient(90deg, rgba(226,236,255,0.04), rgba(226,236,255,0.9))',
      left: '0%',
      right: '100%',
    });
  }

  return (
    <div className="legend">
      {items.length === 0 ? (
        <p className="legend__empty">Включите слой, чтобы увидеть шкалу.</p>
      ) : (
        items.map((item) => (
          <div className="legend__item" key={item.key}>
            <div className="legend__row">
              <span>{item.label}</span>
              <span className="legend__values">
                {item.left} — {item.right}
              </span>
            </div>
            <div className="legend__bar" style={{ background: item.gradient }} />
          </div>
        ))
      )}
    </div>
  );
}
