import * as React from 'react';

/** `localStorage` key that remembers whether the desktop sidebar is collapsed (`'true'` or `'false'`). */
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'oriz:sidebar-collapsed';

/** Hover intent delay before a collapsed sidebar peeks open. */
export const SIDEBAR_PEEK_DELAY_MS = 150;

function readStoredCollapsed(): boolean | null {
  try {
    const value = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    if (value === 'true') return true;
    if (value === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

function writeStoredCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(collapsed));
  } catch {
    // Storage may be disabled (private windows); the in-memory state still works.
  }
}

export interface SidebarRailOptions {
  /** Whether the sidebar can collapse at all. When `false`, `collapsed` is always `false`. */
  collapsible: boolean;
  /** State for the first render and when nothing is stored. */
  defaultCollapsed: boolean;
}

export interface SidebarRail {
  /** Persistent state: the sidebar is collapsed to an icon rail. */
  collapsed: boolean;
  /** Temporary expansion of a collapsed sidebar on hover or keyboard focus. */
  peek: boolean;
  toggle: () => void;
}

/**
 * State for the collapsible desktop sidebar. The first render uses `defaultCollapsed` so it matches the static HTML;
 * the stored choice is read after mount. A collapsed sidebar peeks open after a short hover (`mouseenter`) and on
 * keyboard focus (`focusin`), and closes again once the pointer and the keyboard focus have both left. Escape closes
 * the peek. Focus that comes from a mouse press does not hold the peek open.
 */
export function useSidebarRail(
  ref: React.RefObject<HTMLElement | null>,
  { collapsible, defaultCollapsed }: SidebarRailOptions,
): SidebarRail {
  const [collapsedState, setCollapsedState] = React.useState(defaultCollapsed);
  const [peek, setPeek] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const collapsed = collapsible && collapsedState;

  const clearTimer = React.useCallback(() => {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
  }, []);

  React.useEffect(() => {
    if (!collapsible) return;
    const stored = readStoredCollapsed();
    if (stored !== null) setCollapsedState(stored);
  }, [collapsible]);

  React.useEffect(() => {
    if (!collapsed) {
      clearTimer();
      setPeek(false);
      return;
    }
    const element = ref.current;
    if (!element) return;

    let hovering = false;
    let keyboardFocusWithin = false;
    let pointerPressed = false;

    const onMouseEnter = () => {
      hovering = true;
      clearTimer();
      timer.current = setTimeout(() => {
        timer.current = undefined;
        setPeek(true);
      }, SIDEBAR_PEEK_DELAY_MS);
    };
    const onMouseLeave = () => {
      hovering = false;
      pointerPressed = false;
      clearTimer();
      if (!keyboardFocusWithin) setPeek(false);
    };
    const onMouseDown = () => {
      pointerPressed = true;
    };
    const onMouseUp = () => {
      pointerPressed = false;
    };
    const onFocusIn = () => {
      keyboardFocusWithin = !pointerPressed;
      if (keyboardFocusWithin) {
        clearTimer();
        setPeek(true);
      }
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && element.contains(next)) return;
      keyboardFocusWithin = false;
      if (!hovering) setPeek(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      clearTimer();
      keyboardFocusWithin = false;
      setPeek(false);
    };

    element.addEventListener('mouseenter', onMouseEnter);
    element.addEventListener('mouseleave', onMouseLeave);
    element.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    element.addEventListener('focusin', onFocusIn);
    element.addEventListener('focusout', onFocusOut);
    element.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimer();
      element.removeEventListener('mouseenter', onMouseEnter);
      element.removeEventListener('mouseleave', onMouseLeave);
      element.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      element.removeEventListener('focusin', onFocusIn);
      element.removeEventListener('focusout', onFocusOut);
      element.removeEventListener('keydown', onKeyDown);
    };
  }, [collapsed, ref, clearTimer]);

  const toggle = React.useCallback(() => {
    const next = !collapsedState;
    clearTimer();
    setPeek(false);
    setCollapsedState(next);
    writeStoredCollapsed(next);
  }, [collapsedState, clearTimer]);

  return { collapsed, peek, toggle };
}
