import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export type Theme = 'light' | 'dark' | 'system';

function createThemeStore() {
  const initialTheme: Theme = browser
    ? ((localStorage.getItem('arabicdiraco_theme') as Theme) || 'light')
    : 'light';

  const { subscribe, set } = writable<Theme>(initialTheme);

  /** Only what someone chose is kept. */
  function keep(theme: Theme) {
    if (browser) localStorage.setItem('arabicdiraco_theme', theme);
  }

  function applyTheme(theme: Theme) {
    if (!browser) return;

    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  return {
    subscribe,
    set: (theme: Theme) => {
      set(theme);
      keep(theme);
      applyTheme(theme);
    },
    toggle: () => {
      const current = browser ? (localStorage.getItem('arabicdiraco_theme') as Theme) || 'system' : 'system';
      const next: Theme = current === 'dark' ? 'light' : 'dark';
      set(next);
      keep(next);
      applyTheme(next);
    },
    init: () => {
      if (browser) {
        applyTheme(initialTheme);
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
          const current = (localStorage.getItem('arabicdiraco_theme') as Theme) || 'system';
          if (current === 'system') applyTheme('system');
        });
      }
    }
  };
}

export const themeStore = createThemeStore();
