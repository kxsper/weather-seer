import { useId, type CSSProperties, type ReactNode } from 'react';
import { weatherIcon, type IconKind } from '../lib/weather';

interface WeatherIconProps {
  code: number;
  isDay?: boolean;
  size?: number;
  className?: string;
}

export function WeatherIcon({ code, isDay = true, size = 64, className = '' }: WeatherIconProps) {
  const kind = weatherIcon(code);
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const sunId = `sun-${uid}`;
  const cloudId = `cloud-${uid}`;
  const cloudDarkId = `cloud-dark-${uid}`;
  const rainId = `rain-${uid}`;
  const moonId = `moon-${uid}`;

  return (
    <svg
      className={`wi ${className}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={sunId} x1="18" y1="12" x2="44" y2="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE7A3" />
          <stop offset="0.55" stopColor="#FFC24B" />
          <stop offset="1" stopColor="#FF8A3D" />
        </linearGradient>
        <linearGradient id={cloudId} x1="20" y1="18" x2="38" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F2F7FF" />
          <stop offset="1" stopColor="#A9BBD6" />
        </linearGradient>
        <linearGradient id={cloudDarkId} x1="20" y1="18" x2="40" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#B9C6DC" />
          <stop offset="1" stopColor="#71829E" />
        </linearGradient>
        <linearGradient id={rainId} x1="24" y1="46" x2="36" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#93E4FF" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id={moonId} x1="30" y1="14" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#C7D5EA" />
        </linearGradient>
      </defs>

      {renderKind(kind, isDay, { sunId, cloudId, cloudDarkId, rainId, moonId })}
    </svg>
  );
}

interface Gradients {
  sunId: string;
  cloudId: string;
  cloudDarkId: string;
  rainId: string;
  moonId: string;
}

function Sun({
  x = 32,
  y = 30,
  radius = 11,
  gradId,
}: {
  x?: number;
  y?: number;
  radius?: number;
  gradId: string;
}) {
  const rays = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    rays.push(
      <line
        key={i}
        x1={x + Math.cos(angle) * (radius + 4.5)}
        y1={y + Math.sin(angle) * (radius + 4.5)}
        x2={x + Math.cos(angle) * (radius + 9.5)}
        y2={y + Math.sin(angle) * (radius + 9.5)}
      />,
    );
  }
  return (
    <>
      <g
        className="wi-rays"
        stroke={`url(#${gradId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
        style={{ transformOrigin: `${x}px ${y}px` }}
      >
        {rays}
      </g>
      <circle cx={x} cy={y} r={radius} fill={`url(#${gradId})`} />
      <circle cx={x - radius * 0.32} cy={y - radius * 0.36} r={radius * 0.38} fill="#FFFFFF" opacity="0.2" />
    </>
  );
}

const CLOUD_PATH =
  'M46.5 45.5H18.9a9.2 9.2 0 0 1-1.4-18.28 13.6 13.6 0 0 1 25.8-2.62A10 10 0 0 1 46.5 45.5Z';

function Cloud({
  gradId,
  x = 0,
  y = 0,
  scale = 1,
  opacity = 1,
  className,
}: {
  gradId: string;
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
  className?: string;
}) {
  return (
    <path
      className={className}
      d={CLOUD_PATH}
      fill={`url(#${gradId})`}
      opacity={opacity}
      transform={`translate(${x} ${y}) scale(${scale})`}
    />
  );
}

const DROP_STYLES: CSSProperties[] = [
  { animationDelay: '0s' },
  { animationDelay: '0.45s' },
  { animationDelay: '0.9s' },
  { animationDelay: '0.2s' },
];

function Drops({
  gradId,
  heavy = false,
  count = 3,
}: {
  gradId: string;
  heavy?: boolean;
  count?: number;
}) {
  return (
    <g stroke={`url(#${gradId})`} strokeWidth={heavy ? 3.6 : 3} strokeLinecap="round">
      {Array.from({ length: count }).map((_, index) => {
        const x = 22 + index * 7;
        const y1 = 48 + (index % 2) * 2;
        return (
          <line
            key={index}
            className="wi-drop"
            x1={x}
            y1={y1}
            x2={x - (heavy ? 2 : 1.2)}
            y2={y1 + (heavy ? 9 : 6)}
            style={DROP_STYLES[index % DROP_STYLES.length]}
          />
        );
      })}
    </g>
  );
}

const FLAKE_STYLES: CSSProperties[] = [
  { animationDelay: '0s' },
  { animationDelay: '0.7s' },
  { animationDelay: '1.3s' },
  { animationDelay: '0.35s' },
  { animationDelay: '1s' },
];

function Snowflakes({ count = 3, heavy = false }: { count?: number; heavy?: boolean }) {
  return (
    <g>
      {Array.from({ length: count }).map((_, index) => {
        const x = 22 + index * (heavy ? 6 : 8);
        const y = 51 + (index % 2) * 3;
        return (
          <g
            key={index}
            className="wi-snow"
            transform={`translate(${x} ${y})`}
            stroke="#E8F1FF"
            strokeWidth={heavy ? 1.7 : 1.5}
            strokeLinecap="round"
            style={FLAKE_STYLES[index % FLAKE_STYLES.length]}
          >
            <path d="M0 -4.6V4.6M-4 -2.3L4 2.3M-4 2.3L4 -2.3" />
          </g>
        );
      })}
    </g>
  );
}

function Moon({ gradId }: { gradId: string }) {
  return (
    <>
      <path
        d="M41.8 14.6a17.6 17.6 0 1 0 9.4 30.6 14.6 14.6 0 0 1-9.4-30.6Z"
        fill={`url(#${gradId})`}
      />
      <g fill="#E8F1FF" className="wi-stars">
        <circle cx="15" cy="16" r="1.7" />
        <circle cx="22" cy="10.5" r="1" />
        <circle cx="50" cy="53" r="1.2" />
        <circle cx="12" cy="38" r="1.1" />
      </g>
    </>
  );
}

function FogLines() {
  return (
    <g
      className="wi-fog-lines"
      stroke="#B7C7DE"
      strokeWidth="2.6"
      strokeLinecap="round"
      opacity="0.9"
    >
      <line x1="17" y1="49" x2="45" y2="49" />
      <line x1="21" y1="54.5" x2="49" y2="54.5" />
      <line x1="15" y1="60" x2="38" y2="60" />
    </g>
  );
}

function Bolt() {
  return (
    <path
      className="wi-bolt"
      d="M34 40.5 26.5 53h6.2l-2.9 9.5L41 47.5h-6.4l3.6-7Z"
      fill="#FFD24A"
    />
  );
}

function renderKind(kind: IconKind, isDay: boolean, g: Gradients): ReactNode {
  switch (kind) {
    case 'clear':
      return isDay ? (
        <Sun x={32} y={31} radius={12.5} gradId={g.sunId} />
      ) : (
        <Moon gradId={g.moonId} />
      );

    case 'partly':
      return (
        <>
          {isDay ? (
            <Sun x={23} y={22} radius={8.5} gradId={g.sunId} />
          ) : (
            <g transform="translate(-7 -6) scale(0.8)">
              <Moon gradId={g.moonId} />
            </g>
          )}
          <Cloud gradId={g.cloudId} x={3} y={9} scale={0.94} />
        </>
      );

    case 'cloudy':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-4} y={-3} scale={0.74} opacity={0.75} />
          <Cloud gradId={g.cloudId} x={1} y={8} scale={0.92} />
        </>
      );

    case 'overcast':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-6} y={-2} scale={0.82} opacity={0.9} />
          <Cloud gradId={g.cloudDarkId} x={2} y={10} scale={0.94} />
          <Cloud gradId={g.cloudId} x={-1} y={13} scale={0.72} opacity={0.55} />
        </>
      );

    case 'fog':
      return (
        <>
          <Cloud gradId={g.cloudId} x={0} y={-2} scale={0.9} opacity={0.92} />
          <FogLines />
        </>
      );

    case 'drizzle':
      return (
        <>
          <Cloud gradId={g.cloudId} x={0} y={-1} scale={0.92} />
          <Drops gradId={g.rainId} count={3} />
        </>
      );

    case 'rain':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-1} y={-3} scale={0.92} />
          <Drops gradId={g.rainId} count={3} />
        </>
      );

    case 'heavy-rain':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-2} y={-5} scale={0.94} />
          <Drops gradId={g.rainId} count={4} heavy />
        </>
      );

    case 'showers':
      return (
        <>
          <Sun x={43} y={19} radius={7} gradId={g.sunId} />
          <Cloud gradId={g.cloudId} x={-2} y={0} scale={0.9} />
          <Drops gradId={g.rainId} count={3} />
        </>
      );

    case 'sleet':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-1} y={-3} scale={0.92} />
          <Drops gradId={g.rainId} count={2} />
          <Snowflakes count={2} />
        </>
      );

    case 'snow':
      return (
        <>
          <Cloud gradId={g.cloudId} x={-1} y={-3} scale={0.92} />
          <Snowflakes count={3} />
        </>
      );

    case 'heavy-snow':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-2} y={-5} scale={0.95} />
          <Snowflakes count={5} heavy />
        </>
      );

    case 'thunder':
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-3} y={-6} scale={0.95} />
          <Cloud gradId={g.cloudDarkId} x={3} y={-1} scale={0.8} opacity={0.8} />
          <Bolt />
        </>
      );

    default:
      return (
        <>
          <Cloud gradId={g.cloudDarkId} x={-4} y={-3} scale={0.76} opacity={0.8} />
          <Cloud gradId={g.cloudId} x={1} y={8} scale={0.92} />
        </>
      );
  }
}
