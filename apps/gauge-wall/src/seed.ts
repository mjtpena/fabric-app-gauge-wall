import type { DataStore } from '@x10/shared/data';
import { addDays } from '@x10/shared/lib';
import type { SeedContext } from '@x10/shared/runtime';

import { DEFAULT_CLASS_PRIORS, SITES } from './domain/config';
import { b10Life } from './domain/weibull';
import { MACHINE_CLASSES, type MachineClass, type Schema } from './model';

/** Deterministic mulberry32 PRNG */
function mulberry32(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weibullQuantile(u: number, beta: number, eta: number): number {
  const clamped = Math.min(0.995, Math.max(0.005, u));
  return eta * Math.pow(-Math.log(1 - clamped), 1 / beta);
}

const CLASS_META: Record<
  MachineClass,
  {
    prefix: string;
    names: string[];
    site: string;
    plantedBeta: number;
    plantedEta: number;
    activeCount: number;
    failureCount: number;
    hoursPerDay: number;
    modes: string[];
  }
> = {
  compressor: {
    prefix: 'CMP',
    names: ['Screw Compressor', 'Ammonia Booster', 'Evaporator Compressor', 'Cold-Room Recip'],
    site: SITES[0],
    plantedBeta: 2.6,
    plantedEta: 18000,
    activeCount: 12,
    failureCount: 14,
    hoursPerDay: 18,
    modes: ['Bearing seizure', 'Shaft seal leak', 'Valve plate crack', 'Oil pump wear'],
  },
  boiler: {
    prefix: 'BLR',
    names: ['Steam Boiler', 'Condensing Boiler', 'Feedwater Boiler', 'Header Boiler'],
    site: SITES[1],
    plantedBeta: 2.2,
    plantedEta: 22000,
    activeCount: 10,
    failureCount: 7,
    hoursPerDay: 16,
    modes: ['Tube scale crack', 'Burner refractory', 'Flue damper jam', 'Feed pump seal'],
  },
  chiller: {
    prefix: 'CHL',
    names: ['Glycol Chiller', 'Brine Chiller', 'Centrifugal Chiller', 'Blast Chiller'],
    site: SITES[0],
    plantedBeta: 2.4,
    plantedEta: 19000,
    activeCount: 10,
    failureCount: 6,
    hoursPerDay: 17,
    modes: ['Condenser fouling', 'Expansion valve', 'Impeller erosion', 'VFD IGBT fault'],
  },
  generator: {
    prefix: 'GEN',
    names: ['Standby Diesel', 'Peak Shaver Gen', 'Aux Alternator', 'Transfer Gen'],
    site: SITES[3],
    plantedBeta: 1.8,
    plantedEta: 14000,
    activeCount: 8,
    failureCount: 2, // Spec: one class with only 2 failures -> uses prior
    hoursPerDay: 8,
    modes: ['Injector fouling', 'AVR drift'],
  },
  conveyor: {
    prefix: 'CNV',
    names: ['Pallet Line', 'Sortation Belt', 'Infeed Roller', 'Cold-Dock Chain'],
    site: SITES[2],
    plantedBeta: 1.6,
    plantedEta: 16000,
    activeCount: 10,
    failureCount: 5,
    hoursPerDay: 14,
    modes: ['Gearbox tooth spall', 'Belt splice tear', 'Drive chain stretch', 'Tail pulley bearing'],
  },
  forklift: {
    prefix: 'FLT',
    names: ['Reach Truck', 'Cold-Store Lift', 'Counterbalance', 'Pallet Stacker'],
    site: SITES[2],
    plantedBeta: 0.8,
    plantedEta: 9500,
    activeCount: 10,
    failureCount: 6,
    hoursPerDay: 10,
    modes: ['Controller board', 'Hydraulic hose burst', 'Mast sensor fault', 'Contactor weld'],
  },
};

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const [admin, tech] = ctx.people;
  const rng = mulberry32(20261209);

  const machinesRepo = store.repo('Machine');
  const readingsRepo = store.repo('MeterReading');
  const failuresRepo = store.repo('Failure');
  const tasksRepo = store.repo('Task');
  const priorsRepo = store.repo('ClassPrior');

  // Seed default class priors
  for (const cls of MACHINE_CLASSES) {
    const cfg = DEFAULT_CLASS_PRIORS[cls];
    await priorsRepo.create({
      machineClass: cls,
      beta: cfg.beta,
      eta: cfg.eta,
      downtimeCostPerHour: cfg.downtimeCostPerHour,
      updatedBy: admin.sub,
      updatedAt: addDays(ctx.now, -30),
    });
  }

  let highRiskMachineIds: string[] = [];
  let overdueMachineIds: string[] = [];

  for (const cls of MACHINE_CLASSES) {
    const meta = CLASS_META[cls];
    const b10 = b10Life(meta.plantedBeta, meta.plantedEta);

    // 1. Seed active (running, right-censored) machines: total 60 active across 6 classes
    for (let i = 0; i < meta.activeCount; i++) {
      const num = String(i + 1).padStart(2, '0');
      const tag = `${meta.prefix}-${num}`;
      const baseName = meta.names[i % meta.names.length];
      const criticality = i < 3 ? 3 : i < 7 ? 2 : 1;
      const hoursPerDay = Math.round((meta.hoursPerDay * (0.85 + rng() * 0.3)) * 10) / 10;

      // Plant 3+ machines beyond B10 (including 2 high-hazard compressors & 1 boiler)
      let runHours: number;
      if (cls === 'compressor' && i === 0) {
        runHours = Math.round(meta.plantedEta * 1.18); // High hazard > 20% 14d
      } else if (cls === 'compressor' && i === 1) {
        runHours = Math.round(meta.plantedEta * 1.05); // High hazard
      } else if (cls === 'boiler' && i === 0) {
        runHours = Math.round(meta.plantedEta * 1.12); // Beyond B10
      } else if (cls === 'chiller' && i === 0) {
        runHours = Math.round(b10 * 1.25); // Beyond B10
      } else {
        // Right-censored survivor ages spread cleanly below eta
        const frac = 0.12 + ((i + 0.5) / meta.activeCount) * 0.62;
        runHours = Math.round(meta.plantedEta * frac);
      }

      const ageDays = Math.max(30, Math.round(runHours / Math.max(1, hoursPerDay)));
      const machine = await machinesRepo.create({
        tag,
        name: `${baseName} #${i + 1}`,
        machineClass: cls,
        site: meta.site,
        installedOn: addDays(ctx.now, -ageDays),
        hoursPerDay,
        criticality,
        createdBy: i % 2 === 0 ? admin.sub : tech.sub,
        createdAt: addDays(ctx.now, -ageDays),
      });

      // Earlier reading for tell-tale pin history
      const prevHours = Math.max(100, Math.round(runHours - hoursPerDay * 28));
      await readingsRepo.create({
        machineId: machine.id,
        at: addDays(ctx.now, -30),
        runHours: prevHours,
        createdBy: tech.sub,
      });

      // Latest reading (plant 4 overdue readings > 10 days ago)
      const isOverdue = i === meta.activeCount - 1 && (cls === 'compressor' || cls === 'boiler' || cls === 'conveyor' || cls === 'forklift');
      const readingAgeDays = isOverdue ? -(13 + Math.floor(rng() * 6)) : -(1 + Math.floor(rng() * 5));
      await readingsRepo.create({
        machineId: machine.id,
        at: addDays(ctx.now, readingAgeDays),
        runHours,
        createdBy: tech.sub,
      });

      if (runHours >= b10) {
        highRiskMachineIds.push(machine.id);
      }
      if (isOverdue) {
        overdueMachineIds.push(machine.id);
      }
    }

    // 2. Seed retired machines with logged Failures (total 40 failures across 6 classes)
    // Quantile-spaced Weibull samples with mild deterministic jitter so fitted beta recovers plantedBeta tightly.
    for (let j = 0; j < meta.failureCount; j++) {
      const u = (j + 0.5) / (meta.failureCount + 1.5);
      const jitter = 0.96 + rng() * 0.08;
      const failHours = Math.max(120, Math.round(weibullQuantile(u, meta.plantedBeta, meta.plantedEta) * jitter));
      const retiredTag = `${meta.prefix}-R${String(j + 1).padStart(2, '0')}`;
      const failDaysAgo = 15 + Math.floor(rng() * 320);

      const retired = await machinesRepo.create({
        tag: retiredTag,
        name: `${meta.names[j % meta.names.length]} (Retired ${j + 1})`,
        machineClass: cls,
        site: meta.site,
        installedOn: addDays(ctx.now, -(failDaysAgo + Math.round(failHours / meta.hoursPerDay))),
        hoursPerDay: meta.hoursPerDay,
        criticality: j % 3 === 0 ? 3 : 2,
        createdBy: admin.sub,
        createdAt: addDays(ctx.now, -(failDaysAgo + 100)),
      });

      await failuresRepo.create({
        machineId: retired.id,
        at: addDays(ctx.now, -failDaysAgo),
        runHoursAtFailure: failHours,
        mode: meta.modes[j % meta.modes.length],
        downtimeHours: Math.round((4 + rng() * 14) * 10) / 10,
        createdBy: j % 2 === 0 ? tech.sub : admin.sub,
      });
    }
  }

  // 3. Seed open tasks (including replace tasks on high-risk machines)
  if (highRiskMachineIds[0]) {
    await tasksRepo.create({
      machineId: highRiskMachineIds[0],
      dueOn: addDays(ctx.now, 3),
      kind: 'replace',
      status: 'open',
      resolutionNote: null,
      replacementMachineId: null,
      createdBy: admin.sub,
      createdAt: addDays(ctx.now, -5),
    });
  }
  if (highRiskMachineIds[1]) {
    await tasksRepo.create({
      machineId: highRiskMachineIds[1],
      dueOn: addDays(ctx.now, 6),
      kind: 'service',
      status: 'open',
      resolutionNote: null,
      replacementMachineId: null,
      createdBy: admin.sub,
      createdAt: addDays(ctx.now, -4),
    });
  }
  if (highRiskMachineIds[2]) {
    await tasksRepo.create({
      machineId: highRiskMachineIds[2],
      dueOn: addDays(ctx.now, -2),
      kind: 'replace',
      status: 'open',
      resolutionNote: null,
      replacementMachineId: null,
      createdBy: admin.sub,
      createdAt: addDays(ctx.now, -12),
    });
  }
  if (overdueMachineIds[0]) {
    await tasksRepo.create({
      machineId: overdueMachineIds[0],
      dueOn: addDays(ctx.now, 1),
      kind: 'inspect',
      status: 'open',
      resolutionNote: null,
      replacementMachineId: null,
      createdBy: tech.sub,
      createdAt: addDays(ctx.now, -2),
    });
  }
}
