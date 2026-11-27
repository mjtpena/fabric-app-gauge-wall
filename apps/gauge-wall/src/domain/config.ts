import type { MachineClass } from '../model';

export const HORIZON_DAYS = 14;
export const MIN_FAILURES_FOR_FIT = 3;
export const POOR_FIT_R2_THRESHOLD = 0.85;
export const DUE_PROBABILITY_THRESHOLD = 0.15;
export const CRITICAL_PULSE_THRESHOLD = 0.2;
export const OVERDUE_READING_DAYS = 10;
export const MIN_EXTENSION_REASON_LENGTH = 20;

export const CRITICALITY_WEIGHTS: Record<number, number> = {
  1: 1.0,
  2: 2.2,
  3: 4.5,
};

export interface ClassPriorConfig {
  label: string;
  beta: number;
  eta: number;
  downtimeCostPerHour: number;
  typicalDowntimeHours: number;
}

export const DEFAULT_CLASS_PRIORS: Record<MachineClass, ClassPriorConfig> = {
  compressor: {
    label: 'Compressor',
    beta: 2.4,
    eta: 17500,
    downtimeCostPerHour: 480,
    typicalDowntimeHours: 8,
  },
  boiler: {
    label: 'Boiler',
    beta: 2.1,
    eta: 22000,
    downtimeCostPerHour: 620,
    typicalDowntimeHours: 12,
  },
  chiller: {
    label: 'Chiller',
    beta: 2.3,
    eta: 19000,
    downtimeCostPerHour: 540,
    typicalDowntimeHours: 10,
  },
  generator: {
    label: 'Generator',
    beta: 1.8,
    eta: 14000,
    downtimeCostPerHour: 700,
    typicalDowntimeHours: 6,
  },
  conveyor: {
    label: 'Conveyor',
    beta: 1.5,
    eta: 16000,
    downtimeCostPerHour: 360,
    typicalDowntimeHours: 5,
  },
  forklift: {
    label: 'Forklift',
    beta: 0.85,
    eta: 9500,
    downtimeCostPerHour: 210,
    typicalDowntimeHours: 4,
  },
};

export const SITES = ['North Cold Store', 'Boiler House', 'Loading Bay', 'Power Annex'] as const;
