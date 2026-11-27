import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Gauge Wall — Machine Failure Odds',
  scenes: [
    {
      id: 'step-1',
      say: ['Holiday cold rooms and boilers run flat out, and calendar maintenance misses the units closest to failing.'],
      run: async (h) => {
        const page = h.page;
        await h.goto('/');
        await page.getByTestId('manometer-bulkhead').waitFor();
      },
    },
    {
      id: 'step-2',
      say: ['Gauge Wall mounts every active machine as a brass Bourdon dial on a riveted boiler-room bulkhead.'],
      run: async (h) => {
        await h.pause(400);
      },
    },
    {
      id: 'step-3',
      say: ['Each needle sweeps to the machine’s 14-day Weibull failure probability, entering amber at 15 percent and pulsing red past 20 percent.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByTestId('gauge-CMP-01'));
      },
    },
    {
      id: 'step-4',
      say: ['Switch to the Weibull beta lens to separate wear-out classes from early-life forklift faults.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: /Weibull β/i }));
      },
    },
    {
      id: 'step-5',
      say: ['The Today panel ranks units above risk threshold, overdue meter readings, and open replace orders.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: /14-day odds/i }));
      },
    },
    {
      id: 'step-6',
      say: ['Switch View-As between Reliability lead and Technician to tailor the floor view.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: /Technician/i }));
        await h.click(page.getByRole('button', { name: /Reliability lead/i }));
      },
    },
    {
      id: 'step-7',
      say: ['Probability paper shows the Johnson-ranked Weibull line and R-squared for every machine class.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('link', { name: 'Probability paper' }));
        await page.getByRole('heading', { name: 'Probability paper' }).waitFor();
      },
    },
    {
      id: 'step-8',
      say: ['When a class like Generator has fewer than three failures, Gauge Wall transparently falls back to its configured prior.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: 'Generator' }));
      },
    },
    {
      id: 'step-9',
      say: ['On the Ladder, a replace order cannot be closed without either installing a replacement unit or recording a 20-character extension decision.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('link', { name: 'Ladder' }));
        await page.getByRole('heading', { name: 'Ladder' }).waitFor();
      },
    },
    {
      id: 'step-10',
      say: ['Gauge Wall scores machines, never operators — putting maintenance where the odds are.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('link', { name: 'Bulkhead' }));
        await page.getByTestId('manometer-bulkhead').waitFor();
      },
    },
  ],
};
