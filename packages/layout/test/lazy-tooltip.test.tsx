// @vitest-environment happy-dom
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LabelTooltip } from '../src/components/label-tooltip.js';
import { preloadTooltips } from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await React.act(async () => root.unmount());
  container.remove();
});

const control = (
  <LabelTooltip label="Settings">
    <button type="button" aria-label="Settings">
      gear
    </button>
  </LabelTooltip>
);

describe('lazy Base UI tooltips', () => {
  it('server HTML has the bare control and no tooltip wiring', () => {
    const html = renderToString(control);
    expect(html).toContain('aria-label="Settings"');
    expect(html).not.toContain('data-base-ui');
  });

  it('renders the control first, then wires the tooltip once the chunk loads after mount', async () => {
    await React.act(async () => root.render(control));
    const button = () => container.querySelector('button[aria-label="Settings"]');
    expect(button()).not.toBeNull();
    await React.act(async () => {
      await preloadTooltips();
    });
    expect(button()?.hasAttribute('data-base-ui-tooltip-trigger')).toBe(true);
  });
});
