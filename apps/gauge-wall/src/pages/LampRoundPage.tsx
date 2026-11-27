import { useCallback, useState } from 'react';

import { useAsync, usePolling } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  FilterSelect,
  InlineError,
  Input,
  PageHeader,
  Section,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { DEFAULT_CLASS_PRIORS, SITES } from '../domain/config';
import { loadFleet, recordMeterReading } from '../domain/fleet';
import type { Schema } from '../model';

export function LampRoundPage() {
  const { store, me } = useApp<Schema>();
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => loadFleet(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const evaluations = (state.data?.activeEvaluations ?? [])
    .filter((e) => siteFilter === 'all' || e.machine.site === siteFilter)
    .slice()
    .sort((a, b) => Number(b.readingOverdue) - Number(a.readingOverdue) || b.daysSinceReading - a.daysSinceReading);

  const overdueCount = evaluations.filter((e) => e.readingOverdue).length;

  async function handleSave(machineId: string, currentHours: number) {
    setError(null);
    const raw = drafts[machineId];
    const parsed = Number(raw ?? currentHours);
    setBusyId(machineId);
    try {
      await recordMeterReading(store, me, { machineId, runHours: parsed });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[machineId];
        return next;
      });
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save meter reading.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <PageHeader
        title="Lamp round"
        actions={
          <FilterSelect
            label="Site"
            value={siteFilter}
            onChange={setSiteFilter}
            options={[{ value: 'all', label: 'All sites' }, ...SITES.map((s) => ({ value: s, label: s }))]}
          />
        }
      />

      <StatStrip>
        <Stat label="Active units" value={String(evaluations.length)} />
        <Stat label="Overdue readings" value={String(overdueCount)} />
        <Stat label="Append-only log" value={`${state.data?.readings.length ?? 0} readings`} />
      </StatStrip>

      <InlineError error={error} />

      <Section title="Walking checklist">
        <DataState state={state}>
          {() => (
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Tag</Th>
                    <Th>Machine</Th>
                    <Th>Site</Th>
                    <Th numeric>Last hrs</Th>
                    <Th numeric>Age (days)</Th>
                    <Th>New reading</Th>
                    <Th>Action</Th>
                  </Tr>
                </thead>
                <tbody>
                  {evaluations.map((ev) => {
                    const val = drafts[ev.machine.id] ?? String(Math.round(ev.runHours + ev.machine.hoursPerDay));
                    return (
                      <Tr key={ev.machine.id}>
                        <Td className="font-mono font-medium">{ev.machine.tag}</Td>
                        <Td>
                          <div>{ev.machine.name}</div>
                          <div className="text-xs text-muted">{DEFAULT_CLASS_PRIORS[ev.machine.machineClass].label}</div>
                        </Td>
                        <Td>{ev.machine.site}</Td>
                        <Td numeric>{ev.runHours.toLocaleString()}</Td>
                        <Td numeric>
                          <Badge tone={ev.readingOverdue ? 'warn' : 'ok'}>{ev.daysSinceReading}d</Badge>
                        </Td>
                        <Td>
                          <Input
                            aria-label={`Run hours for ${ev.machine.tag}`}
                            type="number"
                            value={val}
                            onChange={(e) => setDrafts((prev) => ({ ...prev, [ev.machine.id]: e.target.value }))}
                            className="w-28 font-mono"
                          />
                        </Td>
                        <Td>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === ev.machine.id}
                            onClick={() => handleSave(ev.machine.id, ev.runHours)}
                          >
                            Record
                          </Button>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </DataState>
      </Section>
    </div>
  );
}
