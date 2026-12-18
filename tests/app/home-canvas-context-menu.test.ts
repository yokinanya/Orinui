import { describe, expect, it } from 'vitest';

import { shouldIgnoreCanvasContextMenu } from '@/app/HomeCanvasContextMenu';

function mockElement(matches: readonly string[]): EventTarget {
  return {
    closest(selector: string) {
      return matches.some((item) => selector.includes(item)) ? this : null;
    },
  } as unknown as EventTarget;
}

describe('shouldIgnoreCanvasContextMenu', () => {
  it('returns false for null, non-element targets, and blank canvas areas', () => {
    expect(shouldIgnoreCanvasContextMenu(null)).toBe(false);
    expect(shouldIgnoreCanvasContextMenu({} as EventTarget)).toBe(false);
    expect(shouldIgnoreCanvasContextMenu(mockElement([]))).toBe(false);
  });

  it('ignores inputs, textareas, search form, cards, drawers, dock, and dialogs', () => {
    for (const token of [
      'input',
      'textarea',
      '[contenteditable="true"]',
      '[data-home-item]',
      '[data-home-actions]',
      '[data-widget-drawer]',
      '[role="dialog"]',
      '[role="alertdialog"]',
      '[role="menu"]',
      'form[role="search"]',
    ]) {
      expect(shouldIgnoreCanvasContextMenu(mockElement([token])), token).toBe(true);
    }
  });
});
