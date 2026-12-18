export const VIEW_MODES = {
  animated: 'Animated',
  interactive: 'Interactive',
  density: 'Density',
} as const;

export type ViewMode = keyof typeof VIEW_MODES;

export const ALL_VIEWS = Object.keys(VIEW_MODES) as readonly ViewMode[];

export function isViewMode(value: string | undefined): value is ViewMode {
  return value !== undefined && Object.hasOwn(VIEW_MODES, value);
}
