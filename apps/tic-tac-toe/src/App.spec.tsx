import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('Tic-Tac-Toe application', () => {
  it('renders the game as a standalone application', () => {
    const markup = renderToString(createElement(App));
    expect(markup).toContain('Tic-Tac-Toe');
    expect(markup).toContain('Tic-Tac-Toe board');
    expect(markup).not.toContain('THE COLLECTION');
  });
});
