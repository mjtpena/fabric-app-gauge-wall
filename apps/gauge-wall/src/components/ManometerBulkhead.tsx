import { useMemo } from 'react';

import { useReducedMotion, useThemeColors } from '@x10/shared/ui';

import { CRITICAL_PULSE_THRESHOLD, DEFAULT_CLASS_PRIORS, DUE_PROBABILITY_THRESHOLD, SITES } from '../domain/config';
import type { MachineEvaluation } from '../domain/fleet';
import { regimeLabel } from '../domain/weibull';

export type BulkheadLens = 'odds' | 'beta' | 'site' | 'criticality' | 'tasks';

interface ManometerBulkheadProps {
  evaluations: MachineEvaluation[];
  lens: BulkheadLens;
  selectedId: string | null;
  onSelect: (id: string) => void;
  role: 'lead' | 'tech';
}

function probToAngle(p: number): number {
  const clamped = Math.min(0.35, Math.max(0, p));
  // -135 deg (0%) to +135 deg (35%+)
  return -135 + (clamped / 0.35) * 270;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function ManometerBulkhead({
  evaluations,
  lens,
  selectedId,
  onSelect,
}: ManometerBulkheadProps) {
  const reducedMotion = useReducedMotion();
  const colors = useThemeColors();
  const isDark = colors.dark;

  const grouped = useMemo(() => {
    const map = new Map<string, MachineEvaluation[]>();
    for (const site of SITES) map.set(site, []);
    for (const ev of evaluations) {
      const list = map.get(ev.machine.site) ?? [];
      list.push(ev);
      map.set(ev.machine.site, list);
    }
    return Array.from(map.entries()).filter(([, list]) => list.length > 0);
  }, [evaluations]);

  // Layout coordinates for a crisp 1040 x 680 SVG bulkhead
  const layout = useMemo(() => {
    const panels: Array<{
      site: string;
      x: number;
      y: number;
      w: number;
      h: number;
      gauges: Array<{ ev: MachineEvaluation; cx: number; cy: number; r: number }>;
    }> = [];

    const padX = 28;
    const padY = 24;
    const gapX = 20;
    const gapY = 20;
    const colW = 482;
    const rowH = 304;

    grouped.forEach(([site, items], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = padX + col * (colW + gapX);
      const py = padY + row * (rowH + gapY);

      // Sort within site by priority descending so critical gauges lead
      const sorted = items.slice().sort((a, b) => b.p14 - a.p14 || b.machine.criticality - a.machine.criticality);
      const maxCols = sorted.length <= 8 ? 4 : 5;
      const cellW = (colW - 28) / maxCols;
      const rowsNeeded = Math.ceil(sorted.length / maxCols);
      const cellH = (rowH - 52) / Math.max(2, rowsNeeded);

      const gauges = sorted.map((ev, i) => {
        const gc = i % maxCols;
        const gr = Math.floor(i / maxCols);
        const cx = px + 14 + cellW * (gc + 0.5);
        const cy = py + 40 + cellH * (gr + 0.5);
        const baseR = ev.machine.criticality === 3 ? 34 : ev.machine.criticality === 2 ? 29 : 25;
        const r = Math.min(baseR, cellW * 0.43, cellH * 0.41);
        return { ev, cx, cy, r };
      });

      panels.push({ site, x: px, y: py, w: colW, h: rowH, gauges });
    });

    return panels;
  }, [grouped]);

  const bulkheadBg = isDark ? '#1a1816' : '#d8d2c7';
  const plateBg = isDark ? '#24211e' : '#e7e1d6';
  const plateStroke = isDark ? '#3a342e' : '#b7ae9f';
  const rivetFill = isDark ? '#4a433c' : '#9c9283';
  const brassOuter = isDark ? '#b4873e' : '#a77b34';
  const brassInner = isDark ? '#e0b768' : '#d5aa5c';
  const enamelFace = isDark ? '#f4ecd8' : '#fcf8ee';
  const inkDark = '#241e18';
  const warnBand = '#d97706';
  const dangerBand = '#b91c1c';
  const earlyLifeTint = '#0f766e';

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      data-testid="manometer-bulkhead"
    >
      <svg
        viewBox="0 0 1040 660"
        className="h-full w-full max-w-[1160px] object-contain"
        role="img"
        aria-label="Manometer bulkhead showing brass Bourdon pressure gauges for all active machines grouped by site"
      >
        <defs>
          <linearGradient id="gw-brass-bezel" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={brassInner} />
            <stop offset="50%" stopColor={brassOuter} />
            <stop offset="100%" stopColor="#704f1c" />
          </linearGradient>
          <radialGradient id="gw-enamel" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#fffdf7" />
            <stop offset="75%" stopColor={enamelFace} />
            <stop offset="100%" stopColor="#dfd4bc" />
          </radialGradient>
          <linearGradient id="gw-glass-glint" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.42" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <filter id="gw-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#000000" floodOpacity={isDark ? '0.55' : '0.22'} />
          </filter>
        </defs>

        {/* Cast-iron bulkhead backdrop */}
        <rect x="0" y="0" width="1040" height="660" rx="14" fill={bulkheadBg} />

        {/* Subtle riveted cast-iron seam lines */}
        <line x1="520" y1="12" x2="520" y2="648" stroke={plateStroke} strokeWidth="1.5" strokeDasharray="4 6" opacity="0.5" />
        <line x1="12" y1="336" x2="1028" y2="336" stroke={plateStroke} strokeWidth="1.5" strokeDasharray="4 6" opacity="0.5" />

        {layout.map((panel) => (
          <g key={panel.site}>
            {/* Riveted site plate */}
            <rect
              x={panel.x}
              y={panel.y}
              width={panel.w}
              height={panel.h}
              rx="10"
              fill={plateBg}
              stroke={plateStroke}
              strokeWidth="1.5"
            />
            {/* Corner rivets */}
            {[
              [panel.x + 10, panel.y + 10],
              [panel.x + panel.w - 10, panel.y + 10],
              [panel.x + 10, panel.y + panel.h - 10],
              [panel.x + panel.w - 10, panel.y + panel.h - 10],
            ].map(([rx, ry], idx) => (
              <circle key={idx} cx={rx} cy={ry} r="3" fill={rivetFill} />
            ))}

            {/* Brass nameplate */}
            <rect
              x={panel.x + 22}
              y={panel.y + 8}
              width="176"
              height="20"
              rx="3"
              fill={isDark ? '#2f281f' : '#d6c8ad'}
              stroke={brassOuter}
              strokeWidth="0.9"
            />
            <text
              x={panel.x + 30}
              y={panel.y + 21.5}
              fill={isDark ? '#f3d8a3' : '#3a2b14'}
              fontSize="10.5"
              fontWeight="600"
              letterSpacing="0.06em"
            >
              {panel.site.toUpperCase()}
            </text>

            {/* Gauges */}
            {panel.gauges.map(({ ev, cx, cy, r }) => {
              const isSelected = ev.machine.id === selectedId;
              const isCritical = ev.p14 >= CRITICAL_PULSE_THRESHOLD;
              const isWarning = ev.p14 >= DUE_PROBABILITY_THRESHOLD && !isCritical;
              const needleAngle = probToAngle(ev.p14);
              const tellTaleAngle = probToAngle(ev.peakHazardP14);

              // Lens opacity & emphasis
              let opacity = 1;
              if (lens === 'odds' && ev.p14 < 0.08 && !isSelected) opacity = 0.72;
              if (lens === 'criticality' && ev.machine.criticality < 3 && !isSelected) opacity = 0.45;
              if (lens === 'tasks' && ev.openTasks.length === 0 && !ev.readingOverdue && !isSelected) opacity = 0.38;

              const needleTip = polarToCartesian(cx, cy, r * 0.68, needleAngle);
              const needleTail = polarToCartesian(cx, cy, r * 0.22, needleAngle + 180);
              const tellTalePos = polarToCartesian(cx, cy, r * 0.72, tellTaleAngle);

              const warnStart = probToAngle(DUE_PROBABILITY_THRESHOLD);
              const dangerStart = probToAngle(CRITICAL_PULSE_THRESHOLD);
              const maxAngle = 135;

              const betaRingColor =
                ev.fit.regime === 'wear-out'
                  ? warnBand
                  : ev.fit.regime === 'early-life'
                    ? earlyLifeTint
                    : '#6b7280';

              return (
                <g
                  key={ev.machine.id}
                  data-testid={`gauge-${ev.machine.tag}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${ev.machine.tag} ${ev.machine.name}, 14-day failure odds ${(ev.p14 * 100).toFixed(1)}%, ${regimeLabel(ev.fit.regime)}`}
                  onClick={() => onSelect(ev.machine.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(ev.machine.id);
                    }
                  }}
                  style={{ cursor: 'pointer', opacity, transition: 'opacity 180ms ease' }}
                >
                  {/* Selection halo */}
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r + 5}
                      fill="none"
                      stroke={brassInner}
                      strokeWidth="2.5"
                    />
                  )}

                  {/* Critical pulse ring (>20% 14d failure odds) */}
                  {isCritical && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r + 3}
                      fill="none"
                      stroke={dangerBand}
                      strokeWidth="2"
                      opacity="0.85"
                    >
                      {!reducedMotion && (
                        <animate
                          attributeName="opacity"
                          values="0.9;0.25;0.9"
                          dur="1.8s"
                          repeatCount="indefinite"
                        />
                      )}
                    </circle>
                  )}

                  {/* Bevelled brass bezel */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="url(#gw-brass-bezel)"
                    filter="url(#gw-shadow)"
                  />

                  {/* Cream enamel face */}
                  <circle cx={cx} cy={cy} r={r * 0.84} fill="url(#gw-enamel)" stroke="#6c5228" strokeWidth="0.7" />

                  {/* Lens: Weibull beta ring */}
                  {lens === 'beta' && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r * 0.77}
                      fill="none"
                      stroke={betaRingColor}
                      strokeWidth="2.4"
                      opacity="0.7"
                    />
                  )}

                  {/* Amber warning band (15% - 20%) */}
                  <path
                    d={describeArc(cx, cy, r * 0.69, warnStart, dangerStart)}
                    fill="none"
                    stroke={warnBand}
                    strokeWidth={r * 0.11}
                    strokeLinecap="butt"
                  />
                  {/* Red danger band (20%+) */}
                  <path
                    d={describeArc(cx, cy, r * 0.69, dangerStart, maxAngle)}
                    fill="none"
                    stroke={dangerBand}
                    strokeWidth={r * 0.11}
                    strokeLinecap="butt"
                  />

                  {/* Major dial ticks */}
                  {[-135, -90, -45, 0, 45, 90, 135].map((deg) => {
                    const p1 = polarToCartesian(cx, cy, r * 0.62, deg);
                    const p2 = polarToCartesian(cx, cy, r * 0.76, deg);
                    return (
                      <line
                        key={deg}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={inkDark}
                        strokeWidth={deg === 0 || deg === -135 || deg === 135 ? 1.2 : 0.7}
                      />
                    );
                  })}

                  {/* Tell-tale peak hazard pin */}
                  <circle
                    cx={tellTalePos.x}
                    cy={tellTalePos.y}
                    r={Math.max(1.8, r * 0.065)}
                    fill={warnBand}
                    stroke={inkDark}
                    strokeWidth="0.5"
                  />

                  {/* Bourdon needle */}
                  <line
                    x1={needleTail.x}
                    y1={needleTail.y}
                    x2={needleTip.x}
                    y2={needleTip.y}
                    stroke={isCritical ? dangerBand : isWarning ? '#92400e' : inkDark}
                    strokeWidth={Math.max(1.6, r * 0.06)}
                    strokeLinecap="round"
                  />
                  <circle cx={cx} cy={cy} r={Math.max(2.4, r * 0.1)} fill={brassOuter} stroke={inkDark} strokeWidth="0.6" />

                  {/* Censored survivor brass tick at 6 o'clock */}
                  <polygon
                    points={`${cx - 2.5},${cy + r * 0.55} ${cx + 2.5},${cy + r * 0.55} ${cx},${cy + r * 0.68}`}
                    fill={brassOuter}
                  />

                  {/* Glass glint */}
                  <path
                    d={`M ${cx - r * 0.58} ${cy - r * 0.45} A ${r * 0.74} ${r * 0.74} 0 0 1 ${cx + r * 0.52} ${cy - r * 0.52} L ${cx} ${cy} Z`}
                    fill="url(#gw-glass-glint)"
                    pointerEvents="none"
                  />

                  {/* Tag label below dial */}
                  <text
                    x={cx}
                    y={cy + r + 11}
                    textAnchor="middle"
                    fill={isDark ? '#e6dfd3' : '#2c251d'}
                    fontSize="9"
                    fontWeight="600"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {ev.machine.tag}
                  </text>

                  {/* Open task / overdue reading indicator dot */}
                  {(ev.openTasks.length > 0 || ev.readingOverdue) && (
                    <circle
                      cx={cx + r * 0.72}
                      cy={cy - r * 0.72}
                      r="3.5"
                      fill={ev.openTasks.length > 0 ? dangerBand : warnBand}
                      stroke={plateBg}
                      strokeWidth="1"
                    />
                  )}

                  {/* Lens readout pill for beta */}
                  {lens === 'beta' && (
                    <text
                      x={cx}
                      y={cy + r * 0.42}
                      textAnchor="middle"
                      fill={inkDark}
                      fontSize="7.5"
                      fontWeight="700"
                    >
                      β {ev.fit.beta.toFixed(1)}
                    </text>
                  )}

                  {/* Default class hint on hover via title */}
                  <title>
                    {`${ev.machine.tag} — ${ev.machine.name} (${DEFAULT_CLASS_PRIORS[ev.machine.machineClass].label}) | 14d P: ${(ev.p14 * 100).toFixed(1)}% | Run: ${ev.runHours.toLocaleString()} h | B10: ${Math.round(ev.b10).toLocaleString()} h`}
                  </title>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
