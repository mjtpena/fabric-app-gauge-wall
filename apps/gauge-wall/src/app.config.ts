/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  {
    sub: 'demo-admin',
    name: 'Maren Solberg',
    email: 'maren@example.com',
    isAdmin: true,
    role: 'Reliability Lead',
  },
  {
    sub: 'demo-tech',
    name: 'Devon Brooks',
    email: 'devon@example.com',
    isAdmin: false,
    role: 'Technician',
  },
];

export const config: AppConfig<Schema> = {
  appId: 'gauge-wall',
  title: 'Gauge Wall',
  tagline: 'Machine Failure Odds',
  accent: 'amber',
  logoPaths: [
    'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Z',
    'M12 12l4.5-3.5',
    'M7 15.5A6.5 6.5 0 0 1 17 15.5',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Bulkhead', end: true },
    { to: '/lamp-round', label: 'Lamp round' },
    { to: '/wick-book', label: 'Wick book' },
    { to: '/probability-paper', label: 'Probability paper' },
    { to: '/ladder', label: 'Ladder' },
    { to: '/priors', label: 'Class priors' },
    { to: '/about', label: 'About' },
  ],
};
