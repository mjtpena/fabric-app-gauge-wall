import { useCallback, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  Dialog,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  SegmentedControl,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  TextArea,
  Th,
  Tr,
} from '@x10/shared/ui';

import { MIN_EXTENSION_REASON_LENGTH } from '../domain/config';
import { closeTask, createTask, loadFleet } from '../domain/fleet';
import type { Schema, Task, TaskKind } from '../model';

export function LadderPage() {
  const { store, me } = useApp<Schema>();
  const [createOpen, setCreateOpen] = useState(false);
  const [machineId, setMachineId] = useState('');
  const [kind, setKind] = useState<TaskKind>('inspect');
  const [dueOn, setDueOn] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));

  const [closingTask, setClosingTask] = useState<Task | null>(null);
  const [closeMode, setCloseMode] = useState<'replace' | 'extend'>('replace');
  const [replacementTag, setReplacementTag] = useState('');
  const [extensionReason, setExtensionReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => loadFleet(store), [store]);
  const state = useAsync(load, [load]);
  const fleet = state.data;
  const machineMap = new Map((fleet?.machines ?? []).map((m) => [m.id, m]));

  const openTasks = (fleet?.tasks ?? []).filter((t) => t.status === 'open');
  const doneTasks = (fleet?.tasks ?? []).filter((t) => t.status === 'done');

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!machineId) return;
    setError(null);
    setBusy(true);
    try {
      await createTask(store, me, { machineId, kind, dueOn: new Date(dueOn).toISOString() });
      setCreateOpen(false);
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClose(e: React.FormEvent) {
    e.preventDefault();
    if (!closingTask) return;
    setError(null);
    setBusy(true);
    try {
      await closeTask(store, me, closingTask, {
        mode: closingTask.kind === 'replace' ? closeMode : 'complete',
        replacementTag,
        extensionReason,
      });
      setClosingTask(null);
      setReplacementTag('');
      setExtensionReason('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not close task.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <PageHeader
        title="Ladder"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              if (!machineId && fleet?.activeEvaluations[0]) {
                setMachineId(fleet.activeEvaluations[0].machine.id);
              }
              setError(null);
              setCreateOpen(true);
            }}
          >
            New task
          </Button>
        }
      />

      <StatStrip>
        <Stat label="Open tasks" value={String(openTasks.length)} />
        <Stat label="Open replace orders" value={String(openTasks.filter((t) => t.kind === 'replace').length)} />
        <Stat label="Completed" value={String(doneTasks.length)} />
      </StatStrip>

      <Section title="Work orders">
        <DataState state={state}>
          {(data) => (
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Due</Th>
                    <Th>Machine</Th>
                    <Th>Kind</Th>
                    <Th>Status</Th>
                    <Th>Resolution</Th>
                    <Th>Action</Th>
                  </Tr>
                </thead>
                <tbody>
                  {data.tasks
                    .slice()
                    .sort((a, b) => (a.status === b.status ? (a.dueOn < b.dueOn ? -1 : 1) : a.status === 'open' ? -1 : 1))
                    .map((t) => {
                      const m = machineMap.get(t.machineId);
                      return (
                        <Tr key={t.id}>
                          <Td className="font-mono">{t.dueOn.slice(0, 10)}</Td>
                          <Td>
                            <span className="font-mono font-medium">{m?.tag ?? '—'}</span>{' '}
                            <span className="text-muted">{m?.name ?? ''}</span>
                          </Td>
                          <Td>
                            <Badge tone={t.kind === 'replace' ? 'bad' : t.kind === 'service' ? 'warn' : 'info'}>
                              {t.kind}
                            </Badge>
                          </Td>
                          <Td>
                            <Badge tone={t.status === 'open' ? 'warn' : 'ok'}>{t.status}</Badge>
                          </Td>
                          <Td className="max-w-xs truncate text-xs text-muted">{t.resolutionNote ?? '—'}</Td>
                          <Td>
                            {t.status === 'open' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setError(null);
                                  setCloseMode('replace');
                                  setReplacementTag('');
                                  setExtensionReason('');
                                  setClosingTask(t);
                                }}
                              >
                                Close
                              </Button>
                            ) : (
                              <span className="text-xs text-muted">Closed</span>
                            )}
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

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Create maintenance task">
        <form onSubmit={handleCreate} className="space-y-4">
          <InlineError error={error} />
          <Field label="Machine" htmlFor="task-machine">
            <Select id="task-machine" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
              {(fleet?.activeEvaluations ?? []).map((ev) => (
                <option key={ev.machine.id} value={ev.machine.id}>
                  {ev.machine.tag} — {ev.machine.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kind" htmlFor="task-kind">
              <Select id="task-kind" value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
                <option value="inspect">Inspect</option>
                <option value="service">Service</option>
                <option value="replace">Replace</option>
              </Select>
            </Field>
            <Field label="Due date" htmlFor="task-due">
              <Input id="task-due" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} required />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Create task
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={closingTask !== null}
        onClose={() => setClosingTask(null)}
        title={closingTask?.kind === 'replace' ? 'Close replace order' : 'Close maintenance task'}
      >
        <form onSubmit={handleClose} className="space-y-4">
          <InlineError error={error} />
          {closingTask?.kind === 'replace' ? (
            <>
              <SegmentedControl
                label="Resolution mode"
                value={closeMode}
                onChange={(v) => setCloseMode(v as 'replace' | 'extend')}
                options={[
                  { value: 'replace', label: 'Install replacement' },
                  { value: 'extend', label: 'Record extension' },
                ]}
              />
              {closeMode === 'replace' ? (
                <Field label="New replacement machine tag" htmlFor="close-repl-tag">
                  <Input
                    id="close-repl-tag"
                    value={replacementTag}
                    onChange={(e) => setReplacementTag(e.target.value)}
                    placeholder="e.g. CMP-15"
                  />
                </Field>
              ) : (
                <Field label={`Decision to extend (minimum ${MIN_EXTENSION_REASON_LENGTH} characters)`} htmlFor="close-ext-reason">
                  <TextArea
                    id="close-ext-reason"
                    rows={3}
                    value={extensionReason}
                    onChange={(e) => setExtensionReason(e.target.value)}
                    placeholder="Document inspection evidence and next review date…"
                  />
                </Field>
              )}
            </>
          ) : (
            <Field label="Completion note (optional)" htmlFor="close-note">
              <Input id="close-note" value={extensionReason} onChange={(e) => setExtensionReason(e.target.value)} placeholder="Work completed" />
            </Field>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setClosingTask(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Confirm close
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
