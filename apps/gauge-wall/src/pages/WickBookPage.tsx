import { useCallback, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Button,
  DataState,
  Dialog,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { DEFAULT_CLASS_PRIORS } from '../domain/config';
import { loadFleet, logFailure } from '../domain/fleet';
import type { Schema } from '../model';

export function WickBookPage() {
  const { store, me } = useApp<Schema>();
  const [open, setOpen] = useState(false);
  const [machineId, setMachineId] = useState('');
  const [runHours, setRunHours] = useState('');
  const [mode, setMode] = useState('');
  const [downtimeHours, setDowntimeHours] = useState('8');
  const [replacementTag, setReplacementTag] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => loadFleet(store), [store]);
  const state = useAsync(load, [load]);

  const fleet = state.data;
  const machineMap = new Map((fleet?.machines ?? []).map((m) => [m.id, m]));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await logFailure(store, me, {
        machineId,
        runHoursAtFailure: Number(runHours),
        mode,
        downtimeHours: Number(downtimeHours),
        replacementTag: replacementTag.trim() || undefined,
      });
      setOpen(false);
      setMode('');
      setReplacementTag('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log failure.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <PageHeader
        title="Wick book"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              const first = fleet?.activeEvaluations[0];
              if (first) {
                setMachineId(first.machine.id);
                setRunHours(String(Math.round(first.runHours)));
              }
              setOpen(true);
            }}
          >
            Log failure
          </Button>
        }
      />

      <StatStrip>
        <Stat label="Recorded failures" value={String(fleet?.failures.length ?? 0)} />
        <Stat
          label="Total downtime"
          value={`${Math.round((fleet?.failures ?? []).reduce((s, f) => s + f.downtimeHours, 0))} h`}
        />
        <Stat label="Running survivors" value={String(fleet?.activeEvaluations.length ?? 0)} />
      </StatStrip>

      <Section title="Failure register">
        <DataState state={state}>
          {(data) => (
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Date</Th>
                    <Th>Tag</Th>
                    <Th>Class</Th>
                    <Th>Failure mode</Th>
                    <Th numeric>Hours at failure</Th>
                    <Th numeric>Downtime (h)</Th>
                  </Tr>
                </thead>
                <tbody>
                  {data.failures
                    .slice()
                    .sort((a, b) => (a.at < b.at ? 1 : -1))
                    .map((f) => {
                      const m = machineMap.get(f.machineId);
                      return (
                        <Tr key={f.id}>
                          <Td className="font-mono">{f.at.slice(0, 10)}</Td>
                          <Td className="font-mono font-medium">{m?.tag ?? '—'}</Td>
                          <Td>{m ? DEFAULT_CLASS_PRIORS[m.machineClass].label : '—'}</Td>
                          <Td>{f.mode}</Td>
                          <Td numeric>{Math.round(f.runHoursAtFailure).toLocaleString()}</Td>
                          <Td numeric>{f.downtimeHours.toFixed(1)}</Td>
                        </Tr>
                      );
                    })}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </DataState>
      </Section>

      <Dialog open={open} onClose={() => setOpen(false)} title="Log machine failure">
        <form onSubmit={handleSubmit} className="space-y-4">
          <InlineError error={error} />
          <Field label="Machine" htmlFor="fail-machine">
            <Select
              id="fail-machine"
              value={machineId}
              onChange={(e) => {
                setMachineId(e.target.value);
                const found = fleet?.activeEvaluations.find((ev) => ev.machine.id === e.target.value);
                if (found) setRunHours(String(Math.round(found.runHours)));
              }}
            >
              {(fleet?.activeEvaluations ?? []).map((ev) => (
                <option key={ev.machine.id} value={ev.machine.id}>
                  {ev.machine.tag} — {ev.machine.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Run hours at failure" htmlFor="fail-hours">
              <Input id="fail-hours" type="number" value={runHours} onChange={(e) => setRunHours(e.target.value)} required />
            </Field>
            <Field label="Downtime hours" htmlFor="fail-downtime">
              <Input id="fail-downtime" type="number" step="0.5" value={downtimeHours} onChange={(e) => setDowntimeHours(e.target.value)} required />
            </Field>
          </div>
          <Field label="Failure mode" htmlFor="fail-mode">
            <Input id="fail-mode" value={mode} onChange={(e) => setMode(e.target.value)} placeholder="e.g. Bearing seizure" required />
          </Field>
          <Field label="Replacement machine tag (optional — restarts age at 0 h)" htmlFor="fail-repl">
            <Input id="fail-repl" value={replacementTag} onChange={(e) => setReplacementTag(e.target.value)} placeholder="e.g. CMP-13" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              Save failure
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
