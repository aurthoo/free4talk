import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('game collection app', () => {
  it('renders a catalogue of independently deployed games', () => {
    const markup = renderToString(createElement(App));
    expect(markup).toContain('FREE4TALK APP STORE');
    expect(markup).toContain('Tic-Tac-Toe');
    expect(markup).toContain('independent deployment URL');
    expect(markup).not.toContain('Tic-Tac-Toe board');
  });
});
