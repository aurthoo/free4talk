import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('game collection app', () => {
  it('renders the game catalogue shell and first registered game', () => {
    const markup = renderToString(createElement(App));

    expect(markup).toContain('Games');
    expect(markup).toContain('Tic-Tac-Toe');
    expect(markup).toContain('Game catalogue');
  });
});
