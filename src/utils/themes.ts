export type ThemePresetId =
  | 'obsidian-void'
  | 'crimson-noir'
  | 'neon-violet'
  | 'frost-monochrome'
  | 'custom';

export interface ThemeSettings {
  presetId: ThemePresetId;
  bgColor: string;
  surfaceColor: string;
  accentColor: string;
}

export interface ThemePresetDefinition {
  id: Exclude<ThemePresetId, 'custom'>;
  name: string;
  tagline: string;
  bgColor: string;
  surfaceColor: string;
  accentColor: string;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'obsidian-void',
    name: 'Obsidian Platinum',
    tagline: 'Machined carbon & warm ivory titanium',
    bgColor: '#050506',
    surfaceColor: '#0b0c0f',
    accentColor: '#ede6da',
  },
  {
    id: 'crimson-noir',
    name: 'Crimson Noir',
    tagline: 'Volcanic charcoal & deep ruby',
    bgColor: '#060304',
    surfaceColor: '#10080b',
    accentColor: '#f43f5e',
  },
  {
    id: 'neon-violet',
    name: 'Midnight Plum',
    tagline: 'Deep obsidian & muted violet',
    bgColor: '#050409',
    surfaceColor: '#0d0a18',
    accentColor: '#a78bfa',
  },
  {
    id: 'frost-monochrome',
    name: 'Slate Steel',
    tagline: 'Anodized graphite & brushed ice',
    bgColor: '#05070a',
    surfaceColor: '#0b1016',
    accentColor: '#cbd5e1',
  },
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  presetId: 'obsidian-void',
  bgColor: '#050506',
  surfaceColor: '#0b0c0f',
  accentColor: '#ede6da',
};

export const THEME_STORAGE_KEY = 'lux_unblocker_theme_v1';

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex, '#050506').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function shiftHexColor(hex: string, delta: number): string {
  const { r, g, b } = parseHexRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r + delta)}${toHex(g + delta)}${toHex(b + delta)}`;
}

export function computeContrastForeground(accentHex: string): string {
  const { r, g, b } = parseHexRgb(accentHex);
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance >= 0.42 ? '#040406' : '#ffffff';
}

export function normalizeThemeSettings(raw: unknown): ThemeSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_THEME_SETTINGS;
  const obj = raw as Partial<ThemeSettings>;
  const validPreset =
    obj.presetId === 'obsidian-void' ||
    obj.presetId === 'crimson-noir' ||
    obj.presetId === 'neon-violet' ||
    obj.presetId === 'frost-monochrome' ||
    obj.presetId === 'custom'
      ? obj.presetId
      : 'obsidian-void';

  return {
    presetId: validPreset,
    bgColor: normalizeHexColor(obj.bgColor, DEFAULT_THEME_SETTINGS.bgColor),
    surfaceColor: normalizeHexColor(obj.surfaceColor, DEFAULT_THEME_SETTINGS.surfaceColor),
    accentColor: normalizeHexColor(obj.accentColor, DEFAULT_THEME_SETTINGS.accentColor),
  };
}

export function getPresetThemeSettings(presetId: Exclude<ThemePresetId, 'custom'>): ThemeSettings {
  const found = THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0];
  return {
    presetId: found.id,
    bgColor: found.bgColor,
    surfaceColor: found.surfaceColor,
    accentColor: found.accentColor,
  };
}

export function buildThemeCssVariables(theme: ThemeSettings): Record<string, string> {
  const bg = normalizeHexColor(theme.bgColor, DEFAULT_THEME_SETTINGS.bgColor);
  const surface = normalizeHexColor(theme.surfaceColor, DEFAULT_THEME_SETTINGS.surfaceColor);
  const accent = normalizeHexColor(theme.accentColor, DEFAULT_THEME_SETTINGS.accentColor);
  const { r, g, b } = parseHexRgb(accent);
  const surfaceHover = shiftHexColor(surface, 10);

  return {
    '--lux-bg': bg,
    '--lux-surface': surface,
    '--lux-surface-hover': surfaceHover,
    '--lux-accent': accent,
    '--lux-accent-fg': computeContrastForeground(accent),
    '--lux-accent-soft': `rgba(${r}, ${g}, ${b}, 0.12)`,
    '--lux-glow': `rgba(${r}, ${g}, ${b}, 0.22)`,
    '--lux-border': `rgba(255, 255, 255, 0.085)`,
    '--lux-border-strong': `rgba(${r}, ${g}, ${b}, 0.34)`,
  };
}

export function applyThemeToDocument(theme: ThemeSettings): void {
  if (typeof document === 'undefined') return;
  const vars = buildThemeCssVariables(theme);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export function readStoredThemeSettings(): ThemeSettings {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_SETTINGS;
    return normalizeThemeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_THEME_SETTINGS;
  }
}

export function saveStoredThemeSettings(theme: ThemeSettings): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage quota errors
  }
}
