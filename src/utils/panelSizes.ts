export interface PanelSizes {
  toolRailW: number;
  deskToolW: number;
  inspectorW: number;
  deskColorW: number;
  frameHeight: number;
}

export const PANEL_SIZE_LIMITS = {
  toolRailW: { min: 48, max: 200, default: 80 },
  deskToolW: { min: 36, max: 148, default: 38 },
  inspectorW: { min: 210, max: 560, default: 280 },
  deskColorW: { min: 30, max: 148, default: 34 },
  frameHeight: { min: 42, max: 180, default: 54 },
} as const;

export const DEFAULT_PANEL_SIZES: PanelSizes = {
  toolRailW: PANEL_SIZE_LIMITS.toolRailW.default,
  deskToolW: PANEL_SIZE_LIMITS.deskToolW.default,
  inspectorW: PANEL_SIZE_LIMITS.inspectorW.default,
  deskColorW: PANEL_SIZE_LIMITS.deskColorW.default,
  frameHeight: PANEL_SIZE_LIMITS.frameHeight.default,
};

const STORAGE_KEY = 'tw-panel-sizes-v1';

export function clampPanelSize(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.max(min, Math.min(max, value)));
}

export function loadPanelSizes(): PanelSizes {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PANEL_SIZES };
    const parsed = JSON.parse(raw) as Partial<PanelSizes>;
    return {
      toolRailW: clampPanelSize(
        typeof parsed.toolRailW === 'number' ? parsed.toolRailW : DEFAULT_PANEL_SIZES.toolRailW,
        PANEL_SIZE_LIMITS.toolRailW.min,
        PANEL_SIZE_LIMITS.toolRailW.max,
      ),
      deskToolW: clampPanelSize(
        typeof parsed.deskToolW === 'number' ? parsed.deskToolW : DEFAULT_PANEL_SIZES.deskToolW,
        PANEL_SIZE_LIMITS.deskToolW.min,
        PANEL_SIZE_LIMITS.deskToolW.max,
      ),
      inspectorW: clampPanelSize(
        typeof parsed.inspectorW === 'number' ? parsed.inspectorW : DEFAULT_PANEL_SIZES.inspectorW,
        PANEL_SIZE_LIMITS.inspectorW.min,
        PANEL_SIZE_LIMITS.inspectorW.max,
      ),
      deskColorW: clampPanelSize(
        typeof parsed.deskColorW === 'number' ? parsed.deskColorW : DEFAULT_PANEL_SIZES.deskColorW,
        PANEL_SIZE_LIMITS.deskColorW.min,
        PANEL_SIZE_LIMITS.deskColorW.max,
      ),
      frameHeight: clampPanelSize(
        typeof parsed.frameHeight === 'number' ? parsed.frameHeight : DEFAULT_PANEL_SIZES.frameHeight,
        PANEL_SIZE_LIMITS.frameHeight.min,
        PANEL_SIZE_LIMITS.frameHeight.max,
      ),
    };
  } catch {
    return { ...DEFAULT_PANEL_SIZES };
  }
}

export function savePanelSizes(sizes: PanelSizes): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sizes));
  } catch {
    // ignore storage errors
  }
}
