import { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { OlympicsMetrics } from '../types';

interface AxisDef {
  key: keyof OlympicsMetrics;
  label: string;
  short: string;
}

const AXES: AxisDef[] = [
  { key: 'duel1v1', label: '1v1 Duel & Burst', short: '1v1 Duel' },
  { key: 'zonePresence', label: 'Zone & Choke Presence', short: 'Zone' },
  { key: 'tankShred', label: 'Tank Shredding', short: 'Tank Shred' },
  { key: 'heistDps', label: 'Heist Safe DPS', short: 'Heist DPS' },
  { key: 'mobilityEscape', label: 'Mobility & Escape', short: 'Mobility' },
  { key: 'wallUtility', label: 'Wall / Over-Wall Utility', short: 'Wall Util' },
  { key: 'survivability', label: 'Survivability & Sustain', short: 'Survival' },
];

const CX = 210;
const CY = 170;
const RADIUS = 108;
const RINGS = [20, 40, 60, 80, 100];

function polarToCartesian(angleDeg: number, value: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const r = (value / 100) * RADIUS;
  return {
    x: CX + r * Math.cos(rad),
    y: CY + r * Math.sin(rad),
  };
}

function buildPolygonPoints(metrics: OlympicsMetrics): string {
  return AXES.map((axis, i) => {
    const angle = (360 / AXES.length) * i;
    const pt = polarToCartesian(angle, metrics[axis.key]);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');
}

interface OlympicsRadarChartProps {
  primaryName: string;
  primaryMetrics: OlympicsMetrics;
  compareName?: string;
  compareMetrics?: OlympicsMetrics;
}

export function OlympicsRadarChart({
  primaryName,
  primaryMetrics,
  compareName,
  compareMetrics,
}: OlympicsRadarChartProps) {
  const [hoveredAxis, setHoveredAxis] = useState<keyof OlympicsMetrics | null>(null);
  const [pinnedAxis, setPinnedAxis] = useState<keyof OlympicsMetrics | null>(null);
  const uid = useId().replace(/:/g, '');
  const primaryGradId = `primaryWebGrad-${uid}`;
  const compareGradId = `compareWebGrad-${uid}`;

  const primaryPoints = buildPolygonPoints(primaryMetrics);
  const comparePoints = compareMetrics ? buildPolygonPoints(compareMetrics) : null;
  const activeKey = hoveredAxis ?? pinnedAxis;
  const activeAxis = AXES.find((a) => a.key === activeKey) ?? null;

  return (
    <div className="relative flex flex-col items-center">
      {/* Legend */}
      <div className="mb-1 flex flex-wrap items-center justify-center gap-4 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-violet-200">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.8)]" />
          {primaryName}
        </span>
        {compareName && compareMetrics && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <span className="h-2.5 w-2.5 rounded-full border border-amber-400 bg-amber-400/30" />
            vs. {compareName}
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 420 340"
        className="h-auto w-full max-w-[420px] select-none"
        role="img"
        aria-label={`${primaryName} Brawler Olympics Spider Web`}
      >
        <defs>
          <radialGradient id={primaryGradId} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.22" />
          </radialGradient>
          <radialGradient id={compareGradId} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.14" />
          </radialGradient>
        </defs>

        {/* Concentric Spider-Web Rings */}
        {RINGS.map((ring) => {
          const pts = AXES.map((_, i) => {
            const p = polarToCartesian((360 / AXES.length) * i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke={ring === 100 ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.13)'}
              strokeWidth={ring === 100 ? 1.2 : 0.9}
              strokeDasharray={ring === 60 ? '3 3' : undefined}
            />
          );
        })}

        {/* Radial Spokes & Directional Axis Labels */}
        {AXES.map((axis, i) => {
          const angle = (360 / AXES.length) * i;
          const outer = polarToCartesian(angle, 100);
          const labelPt = polarToCartesian(angle, 118);
          const isActive = activeKey === axis.key;
          const val = primaryMetrics[axis.key];
          const textAnchor =
            labelPt.x > CX + 22 ? 'start' : labelPt.x < CX - 22 ? 'end' : 'middle';

          return (
            <g key={axis.key}>
              <line
                x1={CX}
                y1={CY}
                x2={outer.x}
                y2={outer.y}
                stroke={isActive ? 'rgba(34,211,238,0.6)' : 'rgba(148,163,184,0.16)'}
                strokeWidth={isActive ? 1.5 : 1}
              />
              {/* Invisible wide hit-target for touch & hover */}
              <line
                x1={CX}
                y1={CY}
                x2={outer.x}
                y2={outer.y}
                stroke="transparent"
                strokeWidth={18}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredAxis(axis.key)}
                onMouseLeave={() => setHoveredAxis(null)}
                onClick={() => setPinnedAxis((prev) => (prev === axis.key ? null : axis.key))}
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor={textAnchor}
                dominantBaseline="middle"
                className={`text-[10.5px] font-bold transition-colors ${
                  isActive ? 'fill-cyan-300' : 'fill-slate-400'
                }`}
              >
                {axis.short}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 12.5}
                textAnchor={textAnchor}
                dominantBaseline="middle"
                className="fill-slate-200 font-mono text-[10px] font-extrabold"
              >
                {val}
                {compareMetrics ? (
                  <tspan className="fill-amber-300">{` (${compareMetrics[axis.key]})`}</tspan>
                ) : null}
              </text>
            </g>
          );
        })}

        {/* Compare Opponent Polygon (Optional Overlay) */}
        {comparePoints && (
          <motion.polygon
            initial={false}
            animate={{ points: comparePoints }}
            transition={{ type: 'spring', stiffness: 220, damping: 24 }}
            fill={`url(#${compareGradId})`}
            stroke="#fbbf24"
            strokeWidth={1.75}
            strokeDasharray="5 3"
          />
        )}

        {/* Primary Brawler Polygon */}
        <motion.polygon
          initial={false}
          animate={{ points: primaryPoints }}
          transition={{ type: 'spring', stiffness: 240, damping: 24 }}
          fill={`url(#${primaryGradId})`}
          stroke="#22d3ee"
          strokeWidth={2.2}
        />

        {/* Primary Vertices with Keyboard/Touch Hit Targets */}
        {AXES.map((axis, i) => {
          const angle = (360 / AXES.length) * i;
          const pt = polarToCartesian(angle, primaryMetrics[axis.key]);
          const isActive = activeKey === axis.key;
          return (
            <g key={axis.key}>
              <motion.circle
                initial={false}
                animate={{ cx: pt.x, cy: pt.y, r: isActive ? 5.5 : 3.6 }}
                transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                fill={isActive ? '#22d3ee' : '#a78bfa'}
                stroke="#0B0D11"
                strokeWidth={1.5}
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={15}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${axis.label}: ${primaryMetrics[axis.key]} out of 100`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredAxis(axis.key)}
                onMouseLeave={() => setHoveredAxis(null)}
                onFocus={() => setHoveredAxis(axis.key)}
                onBlur={() => setHoveredAxis(null)}
                onClick={() => setPinnedAxis((prev) => (prev === axis.key ? null : axis.key))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPinnedAxis((prev) => (prev === axis.key ? null : axis.key));
                  }
                }}
              />
            </g>
          );
        })}
      </svg>

      {/* Hover / Tap Tooltip Bar */}
      <div className="mt-1 min-h-[26px] text-center text-xs">
        {activeAxis ? (
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-cyan-200">
            <span className="font-bold">{activeAxis.label}:</span>
            <span className="font-mono font-extrabold text-white">
              {primaryMetrics[activeAxis.key]}/100
            </span>
            {compareMetrics && compareName && (
              <span className="font-mono text-amber-300">
                vs {compareName} {compareMetrics[activeAxis.key]} (
                {primaryMetrics[activeAxis.key] - compareMetrics[activeAxis.key] >= 0 ? '+' : ''}
                {primaryMetrics[activeAxis.key] - compareMetrics[activeAxis.key]})
              </span>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">
            Hover or tap any web node for exact breakdown · Click a matchup below to overlay opponent
          </span>
        )}
      </div>
    </div>
  );
}
