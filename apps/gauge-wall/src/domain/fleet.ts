import type { DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermissionError';
  }
}

import {
  limits,
  MACHINE_CLASSES,
  type ClassPrior,
  type Failure,
  type Machine,
  type MachineClass,
  type MeterReading,
  type Schema,
  type Task,
  type TaskKind,
} from '../model';
import {
  DEFAULT_CLASS_PRIORS,
  HORIZON_DAYS,
  MIN_EXTENSION_REASON_LENGTH,
  OVERDUE_READING_DAYS,
} from './config';
import {
  computePriority,
  failureProbability,
  fitWeibull,
  isMachineDue,
  type LifeObservation,
  type WeibullFit,
} from './weibull';

export interface MachineEvaluation {
  machine: Machine;
  latestReading: MeterReading | null;
  runHours: number;
  daysSinceReading: number;
  readingOverdue: boolean;
  failed: boolean;
  failure: Failure | null;
  p14: number;
  peakHazardP14: number;
  b10: number;
  priority: number;
  due: boolean;
  openTasks: Task[];
  fit: WeibullFit;
}

export interface FleetSnapshot {
  machines: Machine[];
  readings: MeterReading[];
  failures: Failure[];
  tasks: Task[];
  priors: Record<MachineClass, ClassPrior | null>;
  fits: Record<MachineClass, WeibullFit>;
  evaluations: MachineEvaluation[];
  activeEvaluations: MachineEvaluation[];
}

export async function loadFleet(store: DataStore<Schema>, now: Date = new Date()): Promise<FleetSnapshot> {
  const [machines, readings, failures, tasks, priorRows] = await Promise.all([
    store.repo('Machine').list(),
    store.repo('MeterReading').list(),
    store.repo('Failure').list(),
    store.repo('Task').list(),
    store.repo('ClassPrior').list(),
  ]);

  const priors = {} as Record<MachineClass, ClassPrior | null>;
  for (const cls of MACHINE_CLASSES) {
    priors[cls] = priorRows.find((p) => p.machineClass === cls) ?? null;
  }

  const failureByMachine = new Map<string, Failure>();
  for (const f of failures) {
    const existing = failureByMachine.get(f.machineId);
    if (!existing || f.at > existing.at) {
      failureByMachine.set(f.machineId, f);
    }
  }

  const readingsByMachine = new Map<string, MeterReading[]>();
  for (const r of readings) {
    const list = readingsByMachine.get(r.machineId) ?? [];
    list.push(r);
    readingsByMachine.set(r.machineId, list);
  }
  for (const list of readingsByMachine.values()) {
    list.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.runHours - a.runHours));
  }

  const tasksByMachine = new Map<string, Task[]>();
  for (const t of tasks) {
    const list = tasksByMachine.get(t.machineId) ?? [];
    list.push(t);
    tasksByMachine.set(t.machineId, list);
  }

  // Fit Weibull per class from failures + latest reading of running machines (suspensions)
  const fits = {} as Record<MachineClass, WeibullFit>;
  for (const cls of MACHINE_CLASSES) {
    const obs: LifeObservation[] = [];
    for (const m of machines) {
      if (m.machineClass !== cls) continue;
      const fail = failureByMachine.get(m.id);
      if (fail) {
        obs.push({ age: fail.runHoursAtFailure, failed: true, label: m.tag });
      } else {
        const latest = readingsByMachine.get(m.id)?.[0];
        if (latest && latest.runHours > 0) {
          obs.push({ age: latest.runHours, failed: false, label: m.tag });
        }
      }
    }
    const priorRow = priors[cls];
    const fallback = DEFAULT_CLASS_PRIORS[cls];
    fits[cls] = fitWeibull(obs, {
      beta: priorRow?.beta ?? fallback.beta,
      eta: priorRow?.eta ?? fallback.eta,
    });
  }

  const nowMs = now.getTime();
  const evaluations: MachineEvaluation[] = machines.map((machine) => {
    const fit = fits[machine.machineClass];
    const fail = failureByMachine.get(machine.id) ?? null;
    const mReadings = readingsByMachine.get(machine.id) ?? [];
    const latestReading = mReadings[0] ?? null;
    const runHours = fail ? fail.runHoursAtFailure : (latestReading?.runHours ?? 0);
    const refIso = latestReading?.at ?? machine.installedOn;
    const daysSinceReading = Math.max(0, Math.floor((nowMs - Date.parse(refIso)) / 86_400_000));
    const readingOverdue = !fail && daysSinceReading > OVERDUE_READING_DAYS;

    const horizonHours = machine.hoursPerDay * HORIZON_DAYS;
    const p14 = fail ? 1 : failureProbability(runHours, horizonHours, fit.beta, fit.eta);

    // Tell-tale pin: peak hazard over recorded history (for beta < 1 early readings may be higher)
    let peakHazardP14 = p14;
    for (const r of mReadings) {
      const rp = failureProbability(r.runHours, horizonHours, fit.beta, fit.eta);
      if (rp > peakHazardP14) peakHazardP14 = rp;
    }

    const priorRow = priors[machine.machineClass];
    const cfg = DEFAULT_CLASS_PRIORS[machine.machineClass];
    const costPerHour = priorRow?.downtimeCostPerHour ?? cfg.downtimeCostPerHour;
    const priority = fail ? 0 : computePriority(p14, machine.criticality, costPerHour, cfg.typicalDowntimeHours);
    const due = !fail && isMachineDue(runHours, fit.b10, p14);
    const openTasks = (tasksByMachine.get(machine.id) ?? []).filter((t) => t.status === 'open');

    return {
      machine,
      latestReading,
      runHours,
      daysSinceReading,
      readingOverdue,
      failed: fail !== null,
      failure: fail,
      p14,
      peakHazardP14,
      b10: fit.b10,
      priority,
      due,
      openTasks,
      fit,
    };
  });

  const activeEvaluations = evaluations
    .filter((e) => !e.failed)
    .sort((a, b) => b.priority - a.priority || b.p14 - a.p14);

  return {
    machines,
    readings,
    failures,
    tasks,
    priors,
    fits,
    evaluations,
    activeEvaluations,
  };
}

export async function recordMeterReading(
  store: DataStore<Schema>,
  actor: Person,
  input: { machineId: string; runHours: number; at?: string },
): Promise<MeterReading> {
  if (!Number.isFinite(input.runHours) || input.runHours < 0) {
    throw new RuleError('Run hours must be a non-negative number.');
  }
  const existing = await store.repo('MeterReading').list();
  const machineReadings = existing.filter((r) => r.machineId === input.machineId);
  const maxHours = machineReadings.reduce((acc, r) => Math.max(acc, r.runHours), 0);
  if (input.runHours < maxHours) {
    throw new RuleError(`Run hours (${input.runHours}) cannot be less than the latest reading (${maxHours} h).`);
  }
  return store.repo('MeterReading').create({
    machineId: input.machineId,
    at: input.at ?? new Date().toISOString(),
    runHours: input.runHours,
    createdBy: actor.sub,
  });
}

export async function logFailure(
  store: DataStore<Schema>,
  actor: Person,
  input: {
    machineId: string;
    runHoursAtFailure: number;
    mode: string;
    downtimeHours: number;
    at?: string;
    replacementTag?: string;
  },
): Promise<{ failure: Failure; replacement: Machine | null }> {
  const mode = input.mode.trim();
  if (mode.length < limits.modeMin || mode.length > limits.modeMax) {
    throw new RuleError(`Failure mode must be between ${limits.modeMin} and ${limits.modeMax} characters.`);
  }
  if (!Number.isFinite(input.runHoursAtFailure) || input.runHoursAtFailure <= 0) {
    throw new RuleError('Run hours at failure must be greater than zero.');
  }
  if (!Number.isFinite(input.downtimeHours) || input.downtimeHours < 0) {
    throw new RuleError('Downtime hours must be zero or greater.');
  }

  const nowIso = input.at ?? new Date().toISOString();
  const failure = await store.repo('Failure').create({
    machineId: input.machineId,
    at: nowIso,
    runHoursAtFailure: input.runHoursAtFailure,
    mode,
    downtimeHours: input.downtimeHours,
    createdBy: actor.sub,
  });

  let replacement: Machine | null = null;
  if (input.replacementTag && input.replacementTag.trim().length >= limits.tagMin) {
    const oldMachine = await store.repo('Machine').get(input.machineId);
    if (oldMachine) {
      replacement = await store.repo('Machine').create({
        tag: input.replacementTag.trim(),
        name: oldMachine.name,
        machineClass: oldMachine.machineClass,
        site: oldMachine.site,
        installedOn: nowIso,
        hoursPerDay: oldMachine.hoursPerDay,
        criticality: oldMachine.criticality,
        createdBy: actor.sub,
        createdAt: nowIso,
      });
    }
  }

  return { failure, replacement };
}

export async function createTask(
  store: DataStore<Schema>,
  actor: Person,
  input: { machineId: string; kind: TaskKind; dueOn: string },
): Promise<Task> {
  return store.repo('Task').create({
    machineId: input.machineId,
    kind: input.kind,
    dueOn: input.dueOn,
    status: 'open',
    resolutionNote: null,
    replacementMachineId: null,
    createdBy: actor.sub,
    createdAt: new Date().toISOString(),
  });
}

/**
 * Rule 5: A `replace` task can be closed only with a new Machine row or a recorded decision to extend (reason 20+ chars).
 */
export async function closeTask(
  store: DataStore<Schema>,
  actor: Person,
  task: Task,
  resolution: {
    mode: 'replace' | 'extend' | 'complete';
    replacementTag?: string;
    extensionReason?: string;
  },
): Promise<{ task: Task; replacement: Machine | null }> {
  if (task.status === 'done') {
    throw new RuleError('Task is already closed.');
  }

  if (task.kind === 'replace') {
    if (resolution.mode === 'replace') {
      const tag = (resolution.replacementTag ?? '').trim();
      if (tag.length < limits.tagMin || tag.length > limits.tagMax) {
        throw new RuleError(
          `Closing a replace task with a new unit requires a replacement tag (${limits.tagMin}–${limits.tagMax} characters).`,
        );
      }
      const oldMachine = await store.repo('Machine').get(task.machineId);
      if (!oldMachine) {
        throw new RuleError('Original machine not found.');
      }
      const nowIso = new Date().toISOString();
      const replacement = await store.repo('Machine').create({
        tag,
        name: oldMachine.name,
        machineClass: oldMachine.machineClass,
        site: oldMachine.site,
        installedOn: nowIso,
        hoursPerDay: oldMachine.hoursPerDay,
        criticality: oldMachine.criticality,
        createdBy: actor.sub,
        createdAt: nowIso,
      });
      const updated = await store.repo('Task').update(task.id, {
        status: 'done',
        replacementMachineId: replacement.id,
        resolutionNote: `Replaced with ${replacement.tag}`,
      });
      return { task: updated, replacement };
    }

    if (resolution.mode === 'extend') {
      const reason = (resolution.extensionReason ?? '').trim();
      if (reason.length < MIN_EXTENSION_REASON_LENGTH) {
        throw new RuleError(
          `Extending a machine past a replace task requires a recorded decision of at least ${MIN_EXTENSION_REASON_LENGTH} characters.`,
        );
      }
      const updated = await store.repo('Task').update(task.id, {
        status: 'done',
        resolutionNote: reason,
      });
      return { task: updated, replacement: null };
    }

    throw new RuleError(
      'A replace task cannot be closed without either a replacement machine or a recorded decision to extend (20+ characters).',
    );
  }

  const updated = await store.repo('Task').update(task.id, {
    status: 'done',
    resolutionNote: resolution.extensionReason?.trim() || 'Completed',
  });
  return { task: updated, replacement: null };
}

export async function updateClassPrior(
  store: DataStore<Schema>,
  actor: Person,
  input: { machineClass: MachineClass; beta: number; eta: number; downtimeCostPerHour: number },
): Promise<ClassPrior> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Reliability Lead can update class priors.');
  }
  if (!Number.isFinite(input.beta) || input.beta <= 0 || input.beta > 12) {
    throw new RuleError('Prior β must be between 0.1 and 12.');
  }
  if (!Number.isFinite(input.eta) || input.eta <= 100) {
    throw new RuleError('Prior η must be greater than 100 hours.');
  }
  if (!Number.isFinite(input.downtimeCostPerHour) || input.downtimeCostPerHour <= 0) {
    throw new RuleError('Downtime cost per hour must be positive.');
  }

  const all = await store.repo('ClassPrior').list();
  const existing = all.find((p) => p.machineClass === input.machineClass);
  const nowIso = new Date().toISOString();
  if (existing) {
    return store.repo('ClassPrior').update(existing.id, {
      beta: input.beta,
      eta: input.eta,
      downtimeCostPerHour: input.downtimeCostPerHour,
      updatedBy: actor.sub,
      updatedAt: nowIso,
    });
  }
  return store.repo('ClassPrior').create({
    machineClass: input.machineClass,
    beta: input.beta,
    eta: input.eta,
    downtimeCostPerHour: input.downtimeCostPerHour,
    updatedBy: actor.sub,
    updatedAt: nowIso,
  });
}

export async function updateMachineCriticality(
  store: DataStore<Schema>,
  actor: Person,
  machineId: string,
  criticality: number,
): Promise<Machine> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Reliability Lead can change machine criticality.');
  }
  if (![1, 2, 3].includes(criticality)) {
    throw new RuleError('Criticality must be 1, 2, or 3.');
  }
  return store.repo('Machine').update(machineId, { criticality });
}
