import type { Key } from './words.ts';

/* Light or dark mode and the colour theme. The choice is kept in this browser, not in the database, so the login page has it too.
   Super Admin and the logo always keep the JewelCare colours. The colours are in themes.css; the two here are for the small sample. */
export const THEMES = { ruby: ['#922940', '#ffd2d7'], bronze: ['#755519', '#f6dfa6'], emerald: ['#136147', '#bdefd7'], sapphire: ['#24569f', '#c9e3ff'], amethyst: ['#694191', '#ead8ff'], wine: ['#641b35', '#e9b54f'] } as const;
export type Theme = keyof typeof THEMES;
export interface Look { theme: Theme; mode: 'light' | 'dark' }
/** For a browser where nobody has chosen yet. public/look.js has it too: change both together. */
export const DEFAULT_LOOK: Look = { theme: 'ruby', mode: 'light' };
export const themeName: Record<Theme, Key> = { bronze: 'themeBronze', emerald: 'themeEmerald', sapphire: 'themeSapphire', ruby: 'themeRuby', amethyst: 'themeAmethyst', wine: 'themeWine' };

export function savedLook(): Look {
  const [theme, mode] = (localStorage.getItem('look') ?? '').split(' ');
  return { theme: theme && Object.hasOwn(THEMES, theme) ? theme as Theme : DEFAULT_LOOK.theme, mode: mode === 'dark' ? 'dark' : 'light' };
}
/** Shows a look and keeps it in this browser. When the page is opened again, public/look.js shows it before the first paint. */
export function showLook(look: Look) {
  const { theme, mode } = look, root = document.documentElement;
  localStorage.setItem('look', `${theme} ${mode}`);
  root.classList.add('still'); root.dataset.theme = theme; root.dataset.mode = mode; void document.body.offsetHeight; root.classList.remove('still'); // all colours change at once, without fading
  barColour();
}
/** The colour of the browser's own bar on a phone. */
export const barColour = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--surface').trim());
