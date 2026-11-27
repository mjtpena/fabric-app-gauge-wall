import {
  Activity,
  BookOpen,
  ClipboardCheck,
  Gauge,
  Info,
  Sliders,
  Wrench,
} from 'lucide-react';

import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const ICONS = [
  <Gauge className="size-4" />,
  <ClipboardCheck className="size-4" />,
  <BookOpen className="size-4" />,
  <Activity className="size-4" />,
  <Wrench className="size-4" />,
  <Sliders className="size-4" />,
  <Info className="size-4" />,
];

mountApp(
  {
    ...config,
    nav: config.nav.map((item, idx) => ({ ...item, icon: ICONS[idx] })),
  },
  <App />,
);
