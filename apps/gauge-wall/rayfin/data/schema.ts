import { AppMarker } from './AppMarker.js';
import { ClassPrior } from './ClassPrior.js';
import { Failure } from './Failure.js';
import { Machine } from './Machine.js';
import { MeterReading } from './MeterReading.js';
import { Person } from './Person.js';
import { Task } from './Task.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  Machine: Machine;
  MeterReading: MeterReading;
  Failure: Failure;
  Task: Task;
  ClassPrior: ClassPrior;
};

export const schema = [Person, AppMarker, Machine, MeterReading, Failure, Task, ClassPrior];
