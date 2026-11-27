import { createMemoryStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';
import { describe, expect, it } from 'vitest';

import { personas } from '../app.config';
import { defs, type Schema } from '../model';
import { seed } from '../seed';
import { DEFAULT_CLASS_PRIORS } from './config';
import { closeTask, loadFleet, PermissionError, RuleError, updateClassPrior } from './fleet';
import { b10Life, computeJohnsonRanks, failureProbability, fitWeibull } from './weibull';

const admin: Person = {
  id: 'p-admin',
  sub: 'demo-admin',
  displayName: 'Maren Solberg',
  email: 'maren@example.com',
  isAdmin: true,
  createdAt: '2026-01-01T00:00:00Z',
};

const tech: Person = {
  id: 'p-tech',
  sub: 'demo-tech',
  displayName: 'Devon Brooks',
  email: 'devon@example.com',
  isAdmin: false,
  createdAt: '2026-01-01T00:00:00Z',
};

describe('Weibull & Johnson rank rules', () => {
  it('AC 1: documented example (failures 150, 560, 800; suspensions 340, 1130; N=5) yields exact adjusted and median ranks', () => {
    const ranked = computeJohnsonRanks([
      { age: 150, failed: true },
      { age: 340, failed: false },
      { age: 560, failed: true },
      { age: 800, failed: true },
      { age: 1130, failed: false },
    ]);

    expect(ranked).toHaveLength(3);
    expect(ranked[0].adjustedRank).toBeCloseTo(1.0, 5);
    expect(ranked[1].adjustedRank).toBeCloseTo(2.25, 5);
    expect(ranked[2].adjustedRank).toBeCloseTo(3.5, 5);

    expect(ranked[0].medianRank).toBeCloseTo(0.13, 3);
    expect(ranked[1].medianRank).toBeCloseTo(0.361, 3);
    expect(ranked[2].medianRank).toBeCloseTo(0.593, 3);
  });

  it('AC 2: fit on seeded compressor failures recovers beta within +-0.4 of 2.6', async () => {
    const store = createMemoryStore<Schema>(defs);
    await seed(store, { now: new Date('2026-12-10T08:00:00Z'), people: [admin, tech], personas });
    const fleet = await loadFleet(store, new Date('2026-12-10T08:00:00Z'));

    const compFit = fleet.fits.compressor;
    expect(compFit.source).toBe('fitted');
    expect(Math.abs(compFit.beta - 2.6)).toBeLessThanOrEqual(0.4);
    expect(compFit.regime).toBe('wear-out');
  });

  it('AC 3: a class with 2 failures uses its configured prior and reports source="prior"', () => {
    const fit = fitWeibull(
      [
        { age: 1200, failed: true },
        { age: 2800, failed: true },
        { age: 4000, failed: false },
        { age: 5200, failed: false },
      ],
      { beta: 1.8, eta: 14000 },
    );

    expect(fit.source).toBe('prior');
    expect(fit.beta).toBe(1.8);
    expect(fit.eta).toBe(14000);
    expect(fit.r2).toBeNull();
    expect(fit.failureCount).toBe(2);
  });

  it('AC 4: P for age 0 is 0 (at h=0) and increases with age when beta > 1; for beta < 1 it falls', () => {
    expect(failureProbability(0, 0, 2.6, 18000)).toBe(0);

    // Wear-out (beta > 1): 14-day failure probability increases with age
    const h = 16 * 14;
    const p0 = failureProbability(0, h, 2.6, 18000);
    const p5k = failureProbability(5000, h, 2.6, 18000);
    const p15k = failureProbability(15000, h, 2.6, 18000);
    expect(p0).toBeLessThan(0.001);
    expect(p5k).toBeGreaterThan(p0);
    expect(p15k).toBeGreaterThan(p5k);

    // Early-life (beta < 1): 14-day failure probability falls with age
    const e100 = failureProbability(100, h, 0.8, 9500);
    const e2000 = failureProbability(2000, h, 0.8, 9500);
    const e10000 = failureProbability(10000, h, 0.8, 9500);
    expect(e2000).toBeLessThan(e100);
    expect(e10000).toBeLessThan(e2000);
  });

  it('AC 5: a replace task cannot be closed without a new machine or a recorded decision (20+ chars)', async () => {
    const store = createMemoryStore<Schema>(defs);
    const m = await store.repo('Machine').create({
      tag: 'CMP-99',
      name: 'Test Compressor',
      machineClass: 'compressor',
      site: 'North Cold Store',
      installedOn: '2023-01-01T00:00:00Z',
      hoursPerDay: 18,
      criticality: 3,
      createdBy: admin.sub,
      createdAt: '2023-01-01T00:00:00Z',
    });
    const task = await store.repo('Task').create({
      machineId: m.id,
      dueOn: '2026-12-12T00:00:00Z',
      kind: 'replace',
      status: 'open',
      resolutionNote: null,
      replacementMachineId: null,
      createdBy: admin.sub,
      createdAt: '2026-12-01T00:00:00Z',
    });

    await expect(closeTask(store, admin, task, { mode: 'complete' })).rejects.toThrow(RuleError);
    await expect(
      closeTask(store, admin, task, { mode: 'extend', extensionReason: 'Too short' }),
    ).rejects.toThrow(RuleError);

    const closed = await closeTask(store, admin, task, {
      mode: 'extend',
      extensionReason: 'Vibration spectrum clean; bearing replacement scheduled for January shutdown.',
    });
    expect(closed.task.status).toBe('done');
    expect(closed.task.resolutionNote).toContain('January shutdown');
  });

  it('enforces admin-only class prior edits and computes B10 life accurately', async () => {
    const store = createMemoryStore<Schema>(defs);
    await expect(
      updateClassPrior(store, tech, {
        machineClass: 'generator',
        beta: 2.0,
        eta: 15000,
        downtimeCostPerHour: 700,
      }),
    ).rejects.toThrow(PermissionError);

    const saved = await updateClassPrior(store, admin, {
      machineClass: 'generator',
      beta: 2.0,
      eta: 15000,
      downtimeCostPerHour: 750,
    });
    expect(saved.beta).toBe(2.0);
    expect(b10Life(2.6, 18000)).toBeCloseTo(18000 * Math.pow(-Math.log(0.9), 1 / 2.6), 2);
    expect(DEFAULT_CLASS_PRIORS.compressor.beta).toBeGreaterThan(1);
  });
});
