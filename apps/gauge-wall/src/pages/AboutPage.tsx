import { Callout, PageHeader, Section } from '@x10/shared/ui';

import {
  CRITICAL_PULSE_THRESHOLD,
  DUE_PROBABILITY_THRESHOLD,
  HORIZON_DAYS,
  MIN_EXTENSION_REASON_LENGTH,
  MIN_FAILURES_FOR_FIT,
  POOR_FIT_R2_THRESHOLD,
} from '../domain/config';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <PageHeader title="About Gauge Wall" />

      <Section title="What it does">
        <p className="text-sm text-fg leading-relaxed">
          Gauge Wall is a reliability desk for cold rooms, boilers, chillers, generators, conveyors, and forklifts.
          Instead of replacing equipment on a fixed calendar or averaging failure ages while ignoring running survivors,
          it fits a 2-parameter Weibull life distribution per machine class using both failures and right-censored
          survivors (Johnson adjusted ranks and Bernard median ranks).
        </p>
      </Section>

      <Section title="Transparent model & thresholds">
        <ul className="list-disc pl-5 space-y-2 text-sm text-fg">
          <li>
            <strong>Right-censored ranking:</strong> For each failure,{' '}
            <code>increment = (N + 1 − prevRank) / (1 + reverseRank)</code> and Bernard median rank{' '}
            <code>F = (i − 0.3) / (N + 0.4)</code>. Least-squares regression of <code>ln(−ln(1 − F))</code> on{' '}
            <code>ln(t)</code> yields shape <code>β</code> and scale <code>η</code>.
          </li>
          <li>
            <strong>Prior fallback:</strong> Classes with fewer than {MIN_FAILURES_FOR_FIT} failures use their
            configured prior <code>(β, η)</code> and display a notice on Probability paper. Fits with{' '}
            <code>R² &lt; {POOR_FIT_R2_THRESHOLD}</code> are flagged as poor fit.
          </li>
          <li>
            <strong>{HORIZON_DAYS}-day failure odds:</strong>{' '}
            <code>P = 1 − exp((t/η)^β − ((t + h)/η)^β)</code> where <code>h = hoursPerDay × {HORIZON_DAYS}</code>.
            A unit is marked due when <code>age ≥ B10</code> or{' '}
            <code>P ≥ {Math.round(DUE_PROBABILITY_THRESHOLD * 100)}%</code>, and pulses red at{' '}
            <code>P ≥ {Math.round(CRITICAL_PULSE_THRESHOLD * 100)}%</code>.
          </li>
          <li>
            <strong>Replace gate:</strong> Closing a <code>replace</code> task requires either installing a replacement
            machine row or recording an extension decision of at least {MIN_EXTENSION_REASON_LENGTH} characters.
          </li>
        </ul>
      </Section>

      <Callout tone="info" title="Scope & limits">
        Gauge Wall scores machines and maintenance schedules — never operators or technicians. It supports reliability
        planning and is not engineering certification, statutory pressure-vessel inspection, or safety advice.
      </Callout>
    </div>
  );
}
