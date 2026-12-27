import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createInitialChessState } from '@free4talk/chess';
import { ChessBoard } from './ChessBoard';

describe('ChessBoard', () => {
  it('keeps board squares keyboard operable', () => {
    const markup = renderToString(createElement(ChessBoard, {
      state: createInitialChessState(),
      orientation: 'w',
      canMove: true,
      onMove: vi.fn(),
    }));
    const buttons = markup.match(/<button\b[^>]*>/g) ?? [];

    expect(buttons).toHaveLength(64);
    expect(buttons.every((button) => button.includes('type="button"'))).toBe(true);
    expect(buttons.every((button) => !button.includes('tabindex="-1"'))).toBe(true);
    expect(buttons.find((button) => button.includes('aria-label="a8, black rook"'))).toContain('disabled');
  });

  it('shows accessible square names and the current turn', () => {
    const markup = renderToString(createElement(ChessBoard, {
      state: createInitialChessState(),
      orientation: 'w',
      canMove: true,
      onMove: vi.fn(),
    }));

    expect(markup).toContain('aria-label="a1, white rook"');
    expect(markup).toContain('aria-label="e8, black king"');
    expect(markup).toContain('White to move');
  });
});
