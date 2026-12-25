import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans/wght.css';
import './styles.css';
import './themes.css';
import { ADMIN } from './api.ts';
import { App } from './App.tsx';
import { barColour } from './look.ts';

const root = createRoot(document.getElementById('root')!);
if (ADMIN) void import('./admin/Admin.tsx').then(m => root.render(<m.Admin />)); else { barColour(); root.render(<App />); }
