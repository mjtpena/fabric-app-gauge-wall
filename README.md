# Gauge Wall

A reliability desk that fits a 2-parameter Weibull curve per machine class from failures and right-censored running survivors, turning run hours into 14-day failure odds so maintenance goes where the risk is. It scores machines, never operators.

![Screenshot](apps/gauge-wall/docs/screenshot.png)


## This repository

```text
apps/gauge-wall/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem

Cold rooms, boilers, generators, and forklifts carry the holiday peak, and calendar maintenance replaces healthy units while high-hour units in wear-out classes run on. Plain averages of failure ages ignore every machine still running. Gauge Wall uses Johnson adjusted ranks and Bernard median ranks to include right-censored survivors in every class fit.

## What it looks like

A riveted cast-iron boiler-room bulkhead mounted with bevelled brass Bourdon pressure gauges, one per active machine grouped by site. Dial size scales with criticality; needles sweep to 14-day Weibull failure probability, entering an amber warning band at 15% and pulsing red past 20%, with a brass tell-tale pin for peak hazard and a brass survivor tick.

- **Lenses:** 14-day odds, Weibull β, Site, Criticality, Tasks.
- **Tools:** Lamp round (meter readings), Wick book (failures), Probability paper (Weibull plot & R²), Ladder (tasks), Class priors (admin).
- **Fallbacks:** Pure SVG centrepiece with reduced-motion support and an accessible fleet hazard register list view.

## Prerequisites

- Microsoft Fabric Apps workload enabled on a capacity workspace with Edit permission.
- Node.js 20+.

## Run locally

```bash
npm install # at repo root
cd apps/gauge-wall
npm run dev        # demo mode with deterministic seed and persona switcher (port 5321)
npm run dev:fabric # connected to Fabric
```

## Deploy

```bash
npx rayfin up --workspace-id <workspace-id>
```

## Seed

```bash
npm run seed:fabric -- --admin-email you@org.com
```

Assign the first persona (`isAdmin: true`) as Reliability Lead to manage class priors and criticality.

## How it works

| Entity | Purpose | Row security |
| --- | --- | --- |
| `Machine` | Active and retired units | Authenticated read/create; owner update/delete (`createdBy`) |
| `MeterReading` | Append-only run-hour log | Authenticated read/create; no update/delete |
| `Failure` | Recorded failure events | Authenticated read/create; owner update/delete (`createdBy`) |
| `Task` | Inspect, service, replace orders | Authenticated read/create; owner update/delete (`createdBy`) |
| `ClassPrior` | Fallback `(β, η)` and downtime cost | Authenticated read; owner create/update; admin enforced in domain |

**Domain rules:** Johnson adjusted ranks + Bernard median ranks, prior fallback when failures < 3, 14-day conditional failure probability, B10 life, and replace-task closure gate (new machine or 20+ char extension decision).

## Known limits

- Admin checks for `ClassPrior` and criticality edits are enforced in `src/domain/fleet.ts` (GraphQL RLS enforces `authenticated` + `updatedBy` ownership).
- Single-mode 2-parameter Weibull assumes one dominant failure mechanism per class; mixed modes surface as `R² < 0.85`.

## Later

- Competing-risks Weibull split by failure mode.
- Automated meter ingestion from building management systems.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 9.9 – Gauge Wall

**Blurb:** Holiday cold rooms, boilers, and chillers work hardest when downtime hurts most. Gauge Wall turns run-hour logs and past failures into a brass Bourdon manometer bulkhead powered by right-censored Weibull reliability analysis. See 14-day failure odds at a glance, inspect Johnson-ranked probability paper, and enforce replacement sign-off on high-risk units — scoring machines, never operators. Built by Datachain Consulting for AI at Work.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
