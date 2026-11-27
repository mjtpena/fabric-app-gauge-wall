import { useCallback, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  DataState,
  InlineError,
  Input,
  PageHeader,
  Section,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { DEFAULT_CLASS_PRIORS } from '../domain/config';
import { loadFleet, updateClassPrior } from '../domain/fleet';
import { MACHINE_CLASSES, type MachineClass, type Schema } from '../model';

export function ClassPriorsPage() {
  const { store, me } = useApp<Schema>();
  const [drafts, setDrafts] = useState<Record<string, { beta: string; eta: string; cost: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<MachineClass | null>(null);

  const load = useCallback(() => loadFleet(store), [store]);
  const state = useAsync(load, [load]);

  async function handleSave(cls: MachineClass) {
    setError(null);
    const current = state.data?.priors[cls];
    const fallback = DEFAULT_CLASS_PRIORS[cls];
    const d = drafts[cls];
    const beta = Number(d?.beta ?? current?.beta ?? fallback.beta);
    const eta = Number(d?.eta ?? current?.eta ?? fallback.eta);
    const downtimeCostPerHour = Number(d?.cost ?? current?.downtimeCostPerHour ?? fallback.downtimeCostPerHour);

    setSaving(cls);
    try {
      await updateClassPrior(store, me, { machineClass: cls, beta, eta, downtimeCostPerHour });
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update prior.');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <PageHeader title="Class priors" />

      {!me.isAdmin ? (
        <Callout tone="info" title="Reliability Lead access required">
          Switch to the Reliability Lead persona to edit class priors (β, η) and hourly downtime cost assumptions.
        </Callout>
      ) : (
        <>
          <InlineError error={error} />
          <Section title="Weibull fallback priors & downtime cost">
            <DataState state={state}>
              {(data) => (
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Class</Th>
                        <Th>Active model</Th>
                        <Th>Prior β</Th>
                        <Th>Prior η (h)</Th>
                        <Th>Downtime $/h</Th>
                        <Th>Action</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {MACHINE_CLASSES.map((cls) => {
                        const row = data.priors[cls];
                        const fit = data.fits[cls];
                        const fallback = DEFAULT_CLASS_PRIORS[cls];
                        const d = drafts[cls] ?? {
                          beta: String(row?.beta ?? fallback.beta),
                          eta: String(row?.eta ?? fallback.eta),
                          cost: String(row?.downtimeCostPerHour ?? fallback.downtimeCostPerHour),
                        };
                        return (
                          <Tr key={cls}>
                            <Td className="font-medium">{fallback.label}</Td>
                            <Td>
                              <Badge tone={fit.source === 'prior' ? 'warn' : 'ok'}>
                                {fit.source === 'prior'
                                  ? `Prior (${fit.failureCount} failures)`
                                  : `Fitted β=${fit.beta.toFixed(2)}`}
                              </Badge>
                            </Td>
                            <Td>
                              <Input
                                aria-label={`Prior beta for ${fallback.label}`}
                                type="number"
                                step="0.1"
                                value={d.beta}
                                onChange={(e) => setDrafts((p) => ({ ...p, [cls]: { ...d, beta: e.target.value } }))}
                                className="w-24 font-mono"
                              />
                            </Td>
                            <Td>
                              <Input
                                aria-label={`Prior eta for ${fallback.label}`}
                                type="number"
                                step="500"
                                value={d.eta}
                                onChange={(e) => setDrafts((p) => ({ ...p, [cls]: { ...d, eta: e.target.value } }))}
                                className="w-28 font-mono"
                              />
                            </Td>
                            <Td>
                              <Input
                                aria-label={`Downtime cost for ${fallback.label}`}
                                type="number"
                                step="10"
                                value={d.cost}
                                onChange={(e) => setDrafts((p) => ({ ...p, [cls]: { ...d, cost: e.target.value } }))}
                                className="w-24 font-mono"
                              />
                            </Td>
                            <Td>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={saving === cls}
                                onClick={() => handleSave(cls)}
                              >
                                Save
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
        </>
      )}
    </div>
  );
}
