import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAsync, usePolling } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  Dialog,
  FloatingPanel,
  Kbd,
  Legend,
  LensBar,
  StagePage,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  useHotkeys,
  ViewAsSwitch,
  ViewToggle,
} from '@x10/shared/ui';

import { ManometerBulkhead, type BulkheadLens } from '../components/ManometerBulkhead';
import { CRITICAL_PULSE_THRESHOLD, DEFAULT_CLASS_PRIORS, DUE_PROBABILITY_THRESHOLD } from '../domain/config';
import { loadFleet } from '../domain/fleet';
import { regimeLabel } from '../domain/weibull';
import type { Schema } from '../model';

const LENSES: Array<{ id: BulkheadLens; label: string; key: string }> = [
  { id: 'odds', label: '14-day odds', key: '1' },
  { id: 'beta', label: 'Weibull β', key: '2' },
  { id: 'site', label: 'Site', key: '3' },
  { id: 'criticality', label: 'Criticality', key: '4' },
  { id: 'tasks', label: 'Tasks', key: '5' },
];

export function HomePage() {
  const { store } = useApp<Schema>();
  const navigate = useNavigate();

  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<BulkheadLens>('odds');
  const [role, setRole] = useState<'lead' | 'tech'>('lead');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  const load = useCallback(() => loadFleet(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  useHotkeys({
    '1': () => setLens('odds'),
    '2': () => setLens('beta'),
    '3': () => setLens('site'),
    '4': () => setLens('criticality'),
    '5': () => setLens('tasks'),
    v: () => setRole((r) => (r === 'lead' ? 'tech' : 'lead')),
    '?': () => setHelpOpen((o) => !o),
    Escape: () => setSelectedId(null),
  });

  const fleet = state.data;

  const selectedEval = useMemo(
    () => fleet?.activeEvaluations.find((e) => e.machine.id === selectedId) ?? null,
    [fleet, selectedId],
  );

  const todayItems = useMemo(() => {
    if (!fleet) return [];
    const items: Array<{ id: string; title: string; meta: string; severity: 'bad' | 'warn' | 'info' }> = [];

    const aboveThreshold = fleet.activeEvaluations.filter((e) => e.due).slice(0, 2);
    for (const ev of aboveThreshold) {
      items.push({
        id: ev.machine.id,
        title: `${ev.machine.tag} · ${(ev.p14 * 100).toFixed(1)}% 14d odds`,
        meta: `${ev.machine.site} · ${ev.runHours.toLocaleString()} h (B10 ${Math.round(ev.b10).toLocaleString()} h)`,
        severity: ev.p14 >= CRITICAL_PULSE_THRESHOLD ? 'bad' : 'warn',
      });
    }

    const wearOut = Object.entries(fleet.fits).find(([, f]) => f.source === 'fitted' && f.beta >= 2.2);
    if (wearOut) {
      const [cls, fit] = wearOut;
      const topInClass = fleet.activeEvaluations.find(
        (e) => e.machine.machineClass === cls && !items.some((i) => i.id === e.machine.id),
      );
      if (topInClass) {
        items.push({
          id: topInClass.machine.id,
          title: `${DEFAULT_CLASS_PRIORS[cls as keyof typeof DEFAULT_CLASS_PRIORS].label} wear-out β=${fit.beta.toFixed(2)}`,
          meta: `R²=${fit.r2?.toFixed(2) ?? '—'} · ${fit.failureCount} failures, ${fit.suspensionCount} running`,
          severity: 'warn',
        });
      }
    }

    const overdue = fleet.activeEvaluations.find((e) => e.readingOverdue);
    if (overdue) {
      items.push({
        id: overdue.machine.id,
        title: `${overdue.machine.tag} reading overdue`,
        meta: `${overdue.daysSinceReading} days since last lamp round`,
        severity: 'info',
      });
    }

    const openReplace = fleet.activeEvaluations.find((e) => e.openTasks.some((t) => t.kind === 'replace'));
    if (openReplace && !items.some((i) => i.id === openReplace.machine.id)) {
      items.push({
        id: openReplace.machine.id,
        title: `${openReplace.machine.tag} open replace order`,
        meta: `${openReplace.openTasks.length} open task(s) on Ladder`,
        severity: 'bad',
      });
    }

    return items.slice(0, 5);
  }, [fleet]);

  const dueCount = fleet?.activeEvaluations.filter((e) => e.due).length ?? 0;
  const activeCount = fleet?.activeEvaluations.length ?? 0;

  return (
    <>
      <StagePage
        label="Manometer bulkhead"
        view={view}
        title="Gauge Wall"
        meta={fleet ? `${activeCount} running · ${dueCount} above risk threshold · 14-day Weibull odds` : 'Loading fleet…'}
        breadcrumb={
          selectedEval
            ? [
                { label: 'Bulkhead', onClick: () => setSelectedId(null) },
                { label: selectedEval.machine.tag },
              ]
            : [{ label: 'Bulkhead' }]
        }
        topRight={
          <div className="flex items-center gap-2">
            <ViewToggle value={view} onChange={setView} stageLabel="Bulkhead" glass={view === 'stage'} />
          </div>
        }
        lenses={
          <LensBar
            lenses={LENSES.map((l) => ({ value: l.id, label: l.label, shortcut: l.key }))}
            value={lens}
            onChange={(v) => setLens(v as BulkheadLens)}
          />
        }
        legend={
          <Legend
            title="Dial key"
            collapsible
            items={[
              { color: '#b4873e', label: 'Dial size = criticality (1–3)' },
              { color: '#d97706', label: `Amber band ≥ ${Math.round(DUE_PROBABILITY_THRESHOLD * 100)}% 14d` },
              { color: '#b91c1c', label: `Pulse red ≥ ${Math.round(CRITICAL_PULSE_THRESHOLD * 100)}% 14d` },
            ]}
          />
        }
        bottomRight={
          <ViewAsSwitch
            options={[
              { value: 'lead', label: 'Reliability lead' },
              { value: 'tech', label: 'Technician' },
            ]}
            value={role}
            onChange={(v) => setRole(v as 'lead' | 'tech')}
          />
        }
        side={
          <TodayPanel
            bare
            items={todayItems}
            activeId={selectedId}
            onSelect={(item) => {
              setSelectedId(item.id);
              setView('stage');
            }}
          />
        }
        sideCount={todayItems.length}
        stage={
          <DataState state={state}>
            {(data) => (
              <div className="relative h-full w-full md:w-[calc(100%-var(--side-w,0px))] p-2 md:p-4">
                <ManometerBulkhead
                  evaluations={data.activeEvaluations}
                  lens={lens}
                  selectedId={selectedId}
                  onSelect={(id) => setSelectedId((prev) => (prev === id ? null : id))}
                  role={role}
                />
                {selectedEval && (
                  <FloatingPanel className="absolute bottom-16 left-4 z-20 w-[300px] max-w-[calc(100%-2rem)] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold">{selectedEval.machine.tag}</span>
                          <Badge tone={selectedEval.p14 >= CRITICAL_PULSE_THRESHOLD ? 'bad' : selectedEval.due ? 'warn' : 'ok'}>
                            {(selectedEval.p14 * 100).toFixed(1)}% 14d
                          </Badge>
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {selectedEval.machine.name} · {selectedEval.machine.site}
                        </p>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => setSelectedId(null)}>
                        Close
                      </Button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <div className="text-muted">Run hours</div>
                      <div className="text-right font-mono">{selectedEval.runHours.toLocaleString()} h</div>
                      <div className="text-muted">B10 life</div>
                      <div className="text-right font-mono">{Math.round(selectedEval.b10).toLocaleString()} h</div>
                      <div className="text-muted">Weibull β / η</div>
                      <div className="text-right font-mono">
                        {selectedEval.fit.beta.toFixed(2)} / {Math.round(selectedEval.fit.eta).toLocaleString()}
                      </div>
                      <div className="text-muted">Model source</div>
                      <div className="text-right">
                        {selectedEval.fit.source === 'prior' ? 'Configured prior' : `Fitted (R² ${selectedEval.fit.r2?.toFixed(2)})`}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="primary" onClick={() => navigate('/lamp-round')}>
                        Log meter
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => navigate('/probability-paper')}>
                        Weibull plot
                      </Button>
                    </div>
                  </FloatingPanel>
                )}
              </div>
            )}
          </DataState>
        }
        list={
          <DataState state={state}>
            {(data) => (
              <div className="p-4 md:p-6">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Tag</Th>
                        <Th>Machine</Th>
                        <Th>Class</Th>
                        <Th>Site</Th>
                        <Th numeric>Run hrs</Th>
                        <Th numeric>B10 hrs</Th>
                        <Th numeric>14d P</Th>
                        <Th>Regime</Th>
                        <Th>Status</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {data.activeEvaluations.map((ev) => (
                        <Tr
                          key={ev.machine.id}
                          onClick={() => {
                            setSelectedId(ev.machine.id);
                            setView('stage');
                          }}
                          className="cursor-pointer"
                        >
                          <Td className="font-mono font-medium">{ev.machine.tag}</Td>
                          <Td>{ev.machine.name}</Td>
                          <Td>{DEFAULT_CLASS_PRIORS[ev.machine.machineClass].label}</Td>
                          <Td>{ev.machine.site}</Td>
                          <Td numeric>{ev.runHours.toLocaleString()}</Td>
                          <Td numeric>{Math.round(ev.b10).toLocaleString()}</Td>
                          <Td numeric>{(ev.p14 * 100).toFixed(1)}%</Td>
                          <Td>{regimeLabel(ev.fit.regime)}</Td>
                          <Td>
                            <Badge tone={ev.p14 >= CRITICAL_PULSE_THRESHOLD ? 'bad' : ev.due ? 'warn' : 'ok'}>
                              {ev.p14 >= CRITICAL_PULSE_THRESHOLD ? 'Critical' : ev.due ? 'Due' : 'Running'}
                            </Badge>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              </div>
            )}
          </DataState>
        }
      />

      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Keyboard shortcuts">
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span>Switch bulkhead lens</span>
            <span className="flex gap-1">
              <Kbd>1</Kbd>–<Kbd>5</Kbd>
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Toggle View-As role</span>
            <Kbd>V</Kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Clear selection</span>
            <Kbd>Esc</Kbd>
          </div>
        </div>
      </Dialog>
    </>
  );
}
