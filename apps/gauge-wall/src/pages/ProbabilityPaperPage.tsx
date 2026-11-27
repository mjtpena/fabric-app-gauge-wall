import { useCallback, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Callout,
  DataState,
  PageHeader,
  Section,
  SegmentedControl,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
  useThemeColors,
} from '@x10/shared/ui';

import { DEFAULT_CLASS_PRIORS } from '../domain/config';
import { loadFleet } from '../domain/fleet';
import { regimeLabel } from '../domain/weibull';
import { MACHINE_CLASSES, type MachineClass, type Schema } from '../model';

export function ProbabilityPaperPage() {
  const { store } = useApp<Schema>();
  const [selectedClass, setSelectedClass] = useState<MachineClass>('compressor');
  const colors = useThemeColors();

  const load = useCallback(() => loadFleet(store), [store]);
  const state = useAsync(load, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <PageHeader title="Probability paper" />

      <div className="overflow-x-auto pb-1">
        <SegmentedControl
          label="Machine class"
          value={selectedClass}
          onChange={(v) => setSelectedClass(v as MachineClass)}
          options={MACHINE_CLASSES.map((c) => ({ value: c, label: DEFAULT_CLASS_PRIORS[c].label }))}
        />
      </div>

      <DataState state={state}>
        {(data) => {
          const fit = data.fits[selectedClass];
          const points = fit.points;
          const xs = points.map((p) => p.x);
          const ys = points.map((p) => p.y);
          const minX = xs.length ? Math.min(...xs) - 0.35 : 5;
          const maxX = xs.length ? Math.max(...xs) + 0.35 : 11;
          const minY = ys.length ? Math.min(...ys, -3) - 0.3 : -3.5;
          const maxY = ys.length ? Math.max(...ys, 0.5) + 0.3 : 1.0;

          const mapX = (x: number) => 64 + ((x - minX) / Math.max(0.1, maxX - minX)) * 520;
          const mapY = (y: number) => 270 - ((y - minY) / Math.max(0.1, maxY - minY)) * 230;
          const lineStartY = fit.beta * (minX - Math.log(fit.eta));
          const lineEndY = fit.beta * (maxX - Math.log(fit.eta));

          return (
            <div className="space-y-6">
              {fit.source === 'prior' && (
                <Callout tone="warn" title="Using configured class prior">
                  {`${DEFAULT_CLASS_PRIORS[selectedClass].label} has only ${fit.failureCount} recorded failure(s) (minimum 3 required for Weibull regression). Hazard calculations use the configured prior (β = ${fit.beta.toFixed(2)}, η = ${Math.round(fit.eta).toLocaleString()} h).`}
                </Callout>
              )}
              {fit.poorFit && (
                <Callout tone="warn" title="Poor Weibull fit (R² < 0.85)">
                  The failure ages show mixed modes or high scatter; review individual failure modes in the Wick book.
                </Callout>
              )}

              <StatStrip>
                <Stat label="Shape β" value={fit.beta.toFixed(2)} />
                <Stat label="Scale η" value={`${Math.round(fit.eta).toLocaleString()} h`} />
                <Stat label="B10 life" value={`${Math.round(fit.b10).toLocaleString()} h`} />
                <Stat label="R²" value={fit.r2 !== null ? fit.r2.toFixed(3) : 'Prior'} />
                <Stat label="Regime" value={regimeLabel(fit.regime)} />
              </StatStrip>

              <Section title="Weibull plot — ln(t) vs ln(−ln(1 − F))">
                <div className="overflow-x-auto rounded-lg border border-border bg-surface p-4">
                  <svg viewBox="0 0 640 310" className="w-full max-w-[720px]" role="img" aria-label="Weibull probability paper plot">
                    {[-3, -2, -1, 0, 1].map((yv) => {
                      const py = mapY(yv);
                      if (py < 30 || py > 280) return null;
                      return (
                        <g key={yv}>
                          <line x1="64" y1={py} x2="584" y2={py} stroke={colors.dark ? '#3a342e' : '#e2dbd0'} strokeDasharray="3 4" />
                          <text x="54" y={py + 4} textAnchor="end" fontSize="10" fill={colors.dark ? '#b7aea2' : '#574f45'}>
                            {yv.toFixed(1)}
                          </text>
                        </g>
                      );
                    })}
                    <line x1="64" y1="270" x2="584" y2="270" stroke={colors.dark ? '#5c5349' : '#9c9283'} />
                    <line x1="64" y1="35" x2="64" y2="270" stroke={colors.dark ? '#5c5349' : '#9c9283'} />

                    <line
                      x1={mapX(minX)}
                      y1={mapY(lineStartY)}
                      x2={mapX(maxX)}
                      y2={mapY(lineEndY)}
                      stroke="#d97706"
                      strokeWidth="2.2"
                      strokeDasharray={fit.source === 'prior' ? '6 4' : undefined}
                    />

                    {points.map((pt, idx) => (
                      <g key={idx}>
                        <circle cx={mapX(pt.x)} cy={mapY(pt.y)} r="4.5" fill="#b45309" stroke="#fffdf7" strokeWidth="1.2">
                          <title>{`${pt.label ?? 'Failure'}: ${Math.round(pt.age)} h, rank ${pt.adjustedRank.toFixed(2)}, F=${(pt.medianRank * 100).toFixed(1)}%`}</title>
                        </circle>
                      </g>
                    ))}

                    <text x="324" y="298" textAnchor="middle" fontSize="11" fill={colors.dark ? '#b7aea2' : '#574f45'}>
                      ln(Run hours t)
                    </text>
                    <text
                      x="18"
                      y="155"
                      textAnchor="middle"
                      fontSize="11"
                      fill={colors.dark ? '#b7aea2' : '#574f45'}
                      transform="rotate(-90 18 155)"
                    >
                      ln(−ln(1 − F))
                    </text>
                  </svg>
                </div>
              </Section>

              <Section title="Johnson adjusted ranks">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Unit</Th>
                        <Th numeric>Failure age (h)</Th>
                        <Th numeric>Adjusted rank i</Th>
                        <Th numeric>Median rank F</Th>
                        <Th numeric>ln(t)</Th>
                        <Th numeric>Y</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {points.map((pt, i) => (
                        <Tr key={i}>
                          <Td className="font-mono">{pt.label ?? `#${i + 1}`}</Td>
                          <Td numeric>{Math.round(pt.age).toLocaleString()}</Td>
                          <Td numeric>{pt.adjustedRank.toFixed(2)}</Td>
                          <Td numeric>{(pt.medianRank * 100).toFixed(1)}%</Td>
                          <Td numeric>{pt.x.toFixed(3)}</Td>
                          <Td numeric>{pt.y.toFixed(3)}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
                <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                  <Badge tone="neutral">{fit.failureCount} failures</Badge>
                  <Badge tone="neutral">{fit.suspensionCount} right-censored survivors</Badge>
                </div>
              </Section>
            </div>
          );
        }}
      </DataState>
    </div>
  );
}
