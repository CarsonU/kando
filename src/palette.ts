/**
 * Curated tag colors. Chosen to stay legible as tinted pills in both light and
 * dark themes (pills use these via color-mix in styles.css). Tags store one of
 * these hex values directly.
 */
export const TAG_COLORS: string[] = [
  '#e5484d', // red
  '#f76b15', // orange
  '#ffb224', // amber
  '#30a46c', // green
  '#12a594', // teal
  '#3e63dd', // blue
  '#6e56cf', // violet
  '#d6409f', // pink
];

export const DEFAULT_TAG_COLOR = TAG_COLORS[5]; // blue

export interface AccentPreset {
  id: string;
  label: string;
  light: { accent: string; strong: string; soft: string };
  dark: { accent: string; strong: string; soft: string };
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'violet',
    label: 'Violet',
    light: { accent: '#6d5efc', strong: '#5847e8', soft: 'rgba(109, 94, 252, 0.12)' },
    dark: { accent: '#8a7dff', strong: '#9a8fff', soft: 'rgba(138, 125, 255, 0.16)' },
  },
  {
    id: 'blue',
    label: 'Blue',
    light: { accent: '#3e63dd', strong: '#3352c2', soft: 'rgba(62, 99, 221, 0.12)' },
    dark: { accent: '#6888ff', strong: '#829dff', soft: 'rgba(104, 136, 255, 0.16)' },
  },
  {
    id: 'teal',
    label: 'Teal',
    light: { accent: '#12a594', strong: '#0d8c7d', soft: 'rgba(18, 165, 148, 0.13)' },
    dark: { accent: '#2cc9b6', strong: '#4dd8c7', soft: 'rgba(44, 201, 182, 0.16)' },
  },
  {
    id: 'green',
    label: 'Emerald',
    light: { accent: '#30a46c', strong: '#268a5a', soft: 'rgba(48, 164, 108, 0.13)' },
    dark: { accent: '#4cc38a', strong: '#67d19e', soft: 'rgba(76, 195, 138, 0.16)' },
  },
  {
    id: 'amber',
    label: 'Amber',
    light: { accent: '#d97706', strong: '#b45309', soft: 'rgba(217, 119, 6, 0.13)' },
    dark: { accent: '#f59e0b', strong: '#fbbf24', soft: 'rgba(245, 158, 11, 0.16)' },
  },
  {
    id: 'rose',
    label: 'Rose',
    light: { accent: '#e5484d', strong: '#ca3238', soft: 'rgba(229, 72, 77, 0.12)' },
    dark: { accent: '#f26469', strong: '#f78084', soft: 'rgba(242, 100, 105, 0.16)' },
  },
];
