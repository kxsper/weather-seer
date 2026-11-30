import type { CSSProperties } from 'react';
import type { RadarData } from '../types';
import { timeInZone } from '../lib/weather';

interface RadarTimelineProps {
  radar: RadarData;
  index: number;
  playing: boolean;
  timeZone: string;
  onIndex: (index: number) => void;
  onPlaying: (playing: boolean) => void;
  onClose: () => void;
}

export function RadarTimeline({
  radar,
  index,
  playing,
  timeZone,
  onIndex,
  onPlaying,
  onClose,
}: RadarTimelineProps) {
  const frames = radar.frames;
  if (frames.length === 0) return null;

  const safeIndex = Math.min(Math.max(index, 0), frames.length - 1);
  const frame = frames[safeIndex];
  const isForecast = frame.kind === 'nowcast';
  const fill = frames.length > 1 ? (safeIndex / (frames.length - 1)) * 100 : 100;
  const liveIndex = Math.max(
    0,
    frames.reduce((last, item, itemIndex) => (item.kind === 'past' ? itemIndex : last), 0),
  );

  return (
    <section className="timeline" aria-label="Временная шкала радара осадков">
      <button
        type="button"
        className="timeline__play"
        onClick={() => onPlaying(!playing)}
        aria-label={playing ? 'Пауза' : 'Включить анимацию радара'}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <rect x="6.5" y="5" width="4" height="14" rx="1.4" />
            <rect x="13.5" y="5" width="4" height="14" rx="1.4" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <path d="M8 5.4v13.2c0 .8.9 1.3 1.6.9l10-6.6a1 1 0 0 0 0-1.7l-10-6.6c-.7-.5-1.6 0-1.6.8Z" />
          </svg>
        )}
      </button>

      <div className="timeline__body">
        <div className="timeline__head">
          <span className={`timeline__badge ${isForecast ? 'is-forecast' : ''}`}>
            {isForecast ? 'Прогноз' : 'Радар'}
          </span>
          <span className="timeline__time">{timeInZone(frame.time, timeZone)}</span>
          <span className="timeline__caption">
            {isForecast ? 'ближайшие 30 минут' : 'прошедшие 2 часа'}
          </span>
          <button
            type="button"
            className="timeline__live"
            onClick={() => {
              onPlaying(false);
              onIndex(liveIndex);
            }}
            title="Перейти к последнему реальному снимку"
          >
            <span className="timeline__live-dot" />
            LIVE
          </button>
        </div>

        <input
          className="timeline__range"
          style={{ '--fill': `${fill}%` } as CSSProperties}
          type="range"
          min={0}
          max={frames.length - 1}
          step={1}
          value={safeIndex}
          aria-label="Кадр радара"
          onChange={(event) => {
            onPlaying(false);
            onIndex(Number(event.target.value));
          }}
        />

        <div className="timeline__scale">
          <span>{timeInZone(frames[0].time, timeZone)}</span>
          <span className="timeline__scale-now">сейчас</span>
          <span>{timeInZone(frames[frames.length - 1].time, timeZone)}</span>
        </div>
      </div>

      <button type="button" className="timeline__close" onClick={onClose} aria-label="Скрыть шкалу радара">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </section>
  );
}
