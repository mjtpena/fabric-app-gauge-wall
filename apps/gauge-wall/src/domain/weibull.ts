import {
  CRITICALITY_WEIGHTS,
  DUE_PROBABILITY_THRESHOLD,
  MIN_FAILURES_FOR_FIT,
  POOR_FIT_R2_THRESHOLD,
} from './config';

export interface LifeObservation {
  age: number;
  failed: boolean;
  label?: string;
}

export interface RankedFailure {
  age: number;
  adjustedRank: number;
  medianRank: number;
  x: number; // ln(t)
  y: number; // ln(-ln(1 - F))
  label?: string;
}

export type BetaRegime = 'early-life' | 'random' | 'wear-out';

export interface WeibullFit {
  beta: number;
  eta: number;
  r2: number | null;
  poorFit: boolean;
  source: 'fitted' | 'prior';
  regime: BetaRegime;
  failureCount: number;
  suspensionCount: number;
  points: RankedFailure[];
  b10: number;
}

/**
 * Rule 1: Johnson adjusted ranks + Bernard median ranks.
 * Sorts failures and suspensions ascending by age (failures before suspensions on ties).
 */
export function computeJohnsonRanks(observations: readonly LifeObservation[]): RankedFailure[] {
  const valid = observations
    .filter((o) => Number.isFinite(o.age) && o.age > 0)
    .slice()
    .sort((a, b) => (a.age !== b.age ? a.age - b.age : a.failed === b.failed ? 0 : a.failed ? -1 : 1));

  const n = valid.length;
  if (n === 0) return [];

  const ranked: RankedFailure[] = [];
  let prevAdjustedRank = 0;

  for (let idx = 0; idx < n; idx++) {
    const obs = valid[idx];
    if (!obs.failed) continue;
    // reverseRank counts units at least as old as this one, itself included.
    const reverseRank = n - idx;
    const increment = (n + 1 - prevAdjustedRank) / (1 + reverseRank);
    const adjustedRank = prevAdjustedRank + increment;
    prevAdjustedRank = adjustedRank;

    const medianRank = (adjustedRank - 0.3) / (n + 0.4);
    const x = Math.log(obs.age);
    const y = Math.log(-Math.log(1 - medianRank));

    ranked.push({
      age: obs.age,
      adjustedRank,
      medianRank,
      x,
      y,
      label: obs.label,
    });
  }

  return ranked;
}

export function classifyBeta(beta: number): BetaRegime {
  if (beta < 0.9) return 'early-life';
  if (beta <= 1.1) return 'random';
  return 'wear-out';
}

export function b10Life(beta: number, eta: number): number {
  if (beta <= 0 || eta <= 0) return 0;
  return eta * Math.pow(-Math.log(0.9), 1 / beta);
}

/**
 * Rule 1 & 2: Fit a 2-parameter Weibull curve via least-squares on (ln t, ln(-ln(1 - F))).
 * Falls back to configured prior when failureCount < MIN_FAILURES_FOR_FIT (3).
 */
export function fitWeibull(
  observations: readonly LifeObservation[],
  prior: { beta: number; eta: number },
): WeibullFit {
  const valid = observations.filter((o) => Number.isFinite(o.age) && o.age > 0);
  const failureCount = valid.filter((o) => o.failed).length;
  const suspensionCount = valid.length - failureCount;
  const points = computeJohnsonRanks(valid);

  if (failureCount < MIN_FAILURES_FOR_FIT || points.length < MIN_FAILURES_FOR_FIT) {
    return {
      beta: prior.beta,
      eta: prior.eta,
      r2: null,
      poorFit: false,
      source: 'prior',
      regime: classifyBeta(prior.beta),
      failureCount,
      suspensionCount,
      points,
      b10: b10Life(prior.beta, prior.eta),
    };
  }

  const m = points.length;
  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
  }
  const meanX = sumX / m;
  const meanY = sumY / m;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  if (sxx <= 1e-12) {
    return {
      beta: prior.beta,
      eta: prior.eta,
      r2: 0,
      poorFit: true,
      source: 'prior',
      regime: classifyBeta(prior.beta),
      failureCount,
      suspensionCount,
      points,
      b10: b10Life(prior.beta, prior.eta),
    };
  }

  const beta = Math.max(0.1, sxy / sxx);
  const intercept = meanY - beta * meanX;
  const eta = Math.exp(-intercept / beta);
  const r2 = syy <= 1e-12 ? 1 : Math.min(1, Math.max(0, (sxy * sxy) / (sxx * syy)));

  return {
    beta,
    eta,
    r2,
    poorFit: r2 < POOR_FIT_R2_THRESHOLD,
    source: 'fitted',
    regime: classifyBeta(beta),
    failureCount,
    suspensionCount,
    points,
    b10: b10Life(beta, eta),
  };
}

/**
 * Rule 3: Conditional failure probability over horizon h given survival to age t.
 * P = 1 - exp((t/eta)^beta - ((t + h)/eta)^beta)
 */
export function failureProbability(age: number, horizonHours: number, beta: number, eta: number): number {
  if (age < 0 || horizonHours <= 0 || beta <= 0 || eta <= 0) return 0;
  const a = age === 0 ? 0 : Math.pow(age / eta, beta);
  const b = Math.pow((age + horizonHours) / eta, beta);
  const p = 1 - Math.exp(a - b);
  return Math.min(1, Math.max(0, p));
}

/**
 * Rule 4: Priority score and due status.
 */
export function computePriority(
  p14: number,
  criticality: number,
  downtimeCostPerHour: number,
  typicalDowntimeHours: number,
): number {
  const weight = CRITICALITY_WEIGHTS[criticality] ?? 1.0;
  return p14 * weight * downtimeCostPerHour * typicalDowntimeHours;
}

export function isMachineDue(age: number, b10: number, p14: number): boolean {
  return age >= b10 || p14 >= DUE_PROBABILITY_THRESHOLD;
}

export function regimeLabel(regime: BetaRegime): string {
  switch (regime) {
    case 'early-life':
      return 'Early-life failures';
    case 'random':
      return 'Random failures';
    case 'wear-out':
      return 'Wear-out';
  }
}
