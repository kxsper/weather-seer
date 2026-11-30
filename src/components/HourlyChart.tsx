import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Forecast } from '../types';
import { hourlyPoints } from '../lib/forecast';
import { fmtTemp, fmtWind } from '../lib/weather';

interface HourlyChartProps {
  forecast: Forecast;
}

const HEIGHT = 208;
const PAD_X = 10;
const PAD_TOP = 34;
const PAD_BOTTOM = 38;
const CHART_H = HEIGHT - PAD_TOP - PAD_BOTTOM;

export function HourlyChart({ forecast }: HourlyChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const points = useMemo(() => hourlyPoints(forecast, 48), [forecast]);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? 0;
      setWidth(Math.max(Math.round(next), 0));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const stats = useMemo(() => {
    const day = points.slice(0, 24);
    if (day.length === 0) return { max: 0, min: 0, prob: 0 };
    return {
      max: Math.max(...day.map((point) => point.temp)),
      min: Math.min(...day.map((point) => point.temp)),
      prob: Math.max(...day.map((point) => point.precipProb)),
    };
  }, [points]);

  if (points.length < 2) {
    return <p className="chart-empty">Недостаточно данных для графика.</p>;
  }

  const innerW = Math.max(width - PAD_X * 2, 10);
  const step = innerW / (points.length - 1);
  const baseY = PAD_TOP + CHART_H;

  const temps = points.map((point) => point.temp);
  const minTemp = Math.min(...temps);
  const maxTemp = Math.max(...temps);
  const rawSpan = Math.max(maxTemp - minTemp, 6);
  const lo = minTemp - rawSpan * 0.2;
  const hi = maxTemp + rawSpan * 0.2;

  const xOf = (index: number) => PAD_X + index * step;
  const yOf = (temperature: number) => PAD_TOP + ((hi - temperature) / (hi - lo)) * CHART_H;

  const curve = smoothPath(points.map((point, index) => ({ x: xOf(index), y: yOf(point.temp) })));
  const area = `${curve} L${xOf(points.length - 1)} ${baseY} L${xOf(0)} ${baseY} Z`;

  const hoverPoint = hover !== null ? points[hover] : null;
  const hoverX = hover !== null ? xOf(hover) : 0;
  const tipX = clamp(hoverX, 84, Math.max(width - 84, 84));

  const hourTicks: number[] = [];
  for (let index = 0; index < points.length; index += 6) hourTicks.push(index);
  if (hourTicks[hourTicks.length - 1] !== points.length - 1) {
    hourTicks.push(points.length - 1);
  }

  const handleMove = (event: ReactPointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const ratio = (localX - PAD_X) / innerW;
    const index = Math.round(ratio * (points.length - 1));
    setHover(clamp(index, 0, points.length - 1));
  };

  const zeroInRange = lo < 0 && hi > 0;

  return (
    <div className="chart-block">
      <div className="chart-head">
        <div>
          <h3 className="chart-title">Ближайшие 48 часов</h3>
          <p className="chart-subtitle">Температура и вероятность осадков</p>
        </div>
        <div className="chart-legend" aria-hidden="true">
          <span className="chart-legend__temp">°C</span>
          <span className="chart-legend__precip">% осадков</span>
        </div>
      </div>

      <div className="chart" ref={wrapRef}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            viewBox={`0 0 ${width} ${HEIGHT}`}
            className="chart__svg"
            role="img"
            aria-label="График температуры и вероятности осадков на 48 часов"
          >
            <defs>
              <linearGradient id="chart-area" x1="0" y1={PAD_TOP} x2="0" y2={baseY} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="rgba(96, 165, 250, 0.32)" />
                <stop offset="1" stopColor="rgba(96, 165, 250, 0)" />
              </linearGradient>
              <linearGradient id="chart-line" x1="0" y1={PAD_TOP} x2="0" y2={baseY} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#FDBA74" />
                <stop offset="0.55" stopColor="#7DD3FC" />
                <stop offset="1" stopColor="#60A5FA" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((fraction) => {
              const y = PAD_TOP + CHART_H * fraction;
              return (
                <line
                  key={fraction}
                  x1={PAD_X}
                  x2={width - PAD_X}
                  y1={y}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.12)"
                  strokeDasharray="3 5"
                />
              );
            })}

            {zeroInRange && (
              <line
                x1={PAD_X}
                x2={width - PAD_X}
                y1={yOf(0)}
                y2={yOf(0)}
                stroke="rgba(226, 232, 240, 0.25)"
                strokeDasharray="2 4"
              />
            )}

            {points.map((point, index) => {
              const barHeight = Math.max((point.precipProb / 100) * 18, point.precipProb > 0 ? 2 : 0);
              if (barHeight < 1) return null;
              return (
                <rect
                  key={point.time}
                  x={xOf(index) - Math.min(step * 0.28, 2.5)}
                  y={HEIGHT - 10 - barHeight}
                  width={Math.max(Math.min(step * 0.56, 5), 1.6)}
                  height={barHeight}
                  rx={1.4}
                  fill="rgba(96, 165, 250, 0.42)"
                />
              );
            })}

            <path d={area} fill="url(#chart-area)" />
            <path d={curve} fill="none" stroke="url(#chart-line)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

            <text x={PAD_X + 2} y={PAD_TOP - 9} className="chart__axis-label">
              {fmtTemp(hi)}
            </text>
            <text x={PAD_X + 2} y={baseY + 12} className="chart__axis-label">
              {fmtTemp(lo)}
            </text>

            {hourTicks.map((index) => (
              <text
                key={`tick-${index}`}
                x={Math.min(Math.max(xOf(index), 18), width - 18)}
                y={HEIGHT - 4}
                textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
                className="chart__tick"
              >
                {points[index].time.slice(11, 16)}
              </text>
            ))}

            {hover !== null && hoverPoint && (
              <g pointerEvents="none">
                <line
                  x1={hoverX}
                  x2={hoverX}
                  y1={PAD_TOP - 6}
                  y2={baseY}
                  stroke="rgba(226, 232, 240, 0.35)"
                  strokeDasharray="3 4"
                />
                <circle cx={hoverX} cy={yOf(hoverPoint.temp)} r="4.5" fill="#0b1220" stroke="#93C5FD" strokeWidth="2" />
              </g>
            )}

            <rect
              x={PAD_X}
              y={0}
              width={innerW}
              height={HEIGHT}
              fill="transparent"
              onPointerMove={handleMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
        )}

        {hover !== null && hoverPoint && (
          <div className="chart-tip" style={{ left: tipX }}>
            <div className="chart-tip__time">
              {points[hover].time.slice(8, 10)}.{points[hover].time.slice(5, 7)} · {points[hover].time.slice(11, 16)}
            </div>
            <div className="chart-tip__temp">
              {fmtTemp(hoverPoint.temp)} <span>{fmtWind(hoverPoint.wind)}</span>
            </div>
            <div className="chart-tip__row">
              Осадки: {Math.round(hoverPoint.precipProb)}% · {hoverPoint.precip.toFixed(1)} мм
            </div>
          </div>
        )}
      </div>

      <div className="chart-stats">
        <div className="chart-stat">
          <span className="chart-stat__label">Максимум за сутки</span>
          <span className="chart-stat__value is-warm">{fmtTemp(stats.max)}</span>
        </div>
        <div className="chart-stat">
          <span className="chart-stat__label">Минимум за сутки</span>
          <span className="chart-stat__value is-cold">{fmtTemp(stats.min)}</span>
        </div>
        <div className="chart-stat">
          <span className="chart-stat__label">Вероятность осадков</span>
          <span className="chart-stat__value is-rain">{Math.round(stats.prob)}%</span>
        </div>
      </div>
    </div>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 2) {
    return `M${points[0].x} ${points[0].y} L${points[1].x} ${points[1].y}`;
  }

  let path = `M${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`;
  }
  return path;
}
