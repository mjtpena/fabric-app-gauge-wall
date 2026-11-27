import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from '@x10/shared/runtime';

import { AboutPage } from './pages/AboutPage';
import { ClassPriorsPage } from './pages/ClassPriorsPage';
import { HomePage } from './pages/HomePage';
import { LadderPage } from './pages/LadderPage';
import { LampRoundPage } from './pages/LampRoundPage';
import { ProbabilityPaperPage } from './pages/ProbabilityPaperPage';
import { WickBookPage } from './pages/WickBookPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<AppShell immersive><HomePage /></AppShell>} />
      <Route path="/lamp-round" element={<AppShell><LampRoundPage /></AppShell>} />
      <Route path="/wick-book" element={<AppShell><WickBookPage /></AppShell>} />
      <Route path="/probability-paper" element={<AppShell><ProbabilityPaperPage /></AppShell>} />
      <Route path="/ladder" element={<AppShell><LadderPage /></AppShell>} />
      <Route path="/priors" element={<AppShell><ClassPriorsPage /></AppShell>} />
      <Route path="/about" element={<AppShell><AboutPage /></AppShell>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
