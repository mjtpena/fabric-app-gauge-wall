import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type MachineClass = 'compressor' | 'boiler' | 'chiller' | 'generator' | 'conveyor' | 'forklift';
export type TaskKind = 'inspect' | 'service' | 'replace';
export type TaskStatus = 'open' | 'done';

export const MACHINE_CLASSES: readonly MachineClass[] = [
  'compressor',
  'boiler',
  'chiller',
  'generator',
  'conveyor',
  'forklift',
] as const;

export const limits = {
  tagMin: 2,
  tagMax: 30,
  nameMin: 3,
  nameMax: 100,
  siteMin: 2,
  siteMax: 60,
  modeMin: 2,
  modeMax: 40,
  resolutionNoteMin: 20,
  resolutionNoteMax: 300,
} as const;

export interface Machine {
  id: string;
  tag: string;
  name: string;
  machineClass: MachineClass;
  site: string;
  installedOn: string;
  hoursPerDay: number;
  criticality: number;
  createdBy: string;
  createdAt: string;
}

export interface MeterReading {
  id: string;
  machineId: string;
  at: string;
  runHours: number;
  createdBy: string;
}

export interface Failure {
  id: string;
  machineId: string;
  at: string;
  runHoursAtFailure: number;
  mode: string;
  downtimeHours: number;
  createdBy: string;
}

export interface Task {
  id: string;
  machineId: string;
  dueOn: string;
  kind: TaskKind;
  status: TaskStatus;
  resolutionNote: string | null;
  replacementMachineId: string | null;
  createdBy: string;
  createdAt: string;
}

export interface ClassPrior {
  id: string;
  machineClass: MachineClass;
  beta: number;
  eta: number;
  downtimeCostPerHour: number;
  updatedBy: string;
  updatedAt: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  Machine: Machine;
  MeterReading: MeterReading;
  Failure: Failure;
  Task: Task;
  ClassPrior: ClassPrior;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  Machine: {
    name: 'Machine',
    fields: {
      id: 'uuid',
      tag: 'text',
      name: 'text',
      machineClass: 'set',
      site: 'text',
      installedOn: 'date',
      hoursPerDay: 'decimal',
      criticality: 'int',
      createdBy: 'text',
      createdAt: 'date',
    },
  },
  MeterReading: {
    name: 'MeterReading',
    fields: {
      id: 'uuid',
      machineId: 'uuid',
      at: 'date',
      runHours: 'decimal',
      createdBy: 'text',
    },
  },
  Failure: {
    name: 'Failure',
    fields: {
      id: 'uuid',
      machineId: 'uuid',
      at: 'date',
      runHoursAtFailure: 'decimal',
      mode: 'text',
      downtimeHours: 'decimal',
      createdBy: 'text',
    },
  },
  Task: {
    name: 'Task',
    fields: {
      id: 'uuid',
      machineId: 'uuid',
      dueOn: 'date',
      kind: 'set',
      status: 'set',
      resolutionNote: 'text',
      replacementMachineId: 'uuid',
      createdBy: 'text',
      createdAt: 'date',
    },
  },
  ClassPrior: {
    name: 'ClassPrior',
    fields: {
      id: 'uuid',
      machineClass: 'set',
      beta: 'decimal',
      eta: 'decimal',
      downtimeCostPerHour: 'decimal',
      updatedBy: 'text',
      updatedAt: 'date',
    },
  },
};
