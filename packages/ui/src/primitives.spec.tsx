import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from './primitives/Button';
import { Panel } from './primitives/Panel';
import { StatusBadge } from './primitives/StatusBadge';

describe('shared UI primitives', () => {
  it('renders semantic buttons with a consistent variant class', () => {
    const markup = renderToString(createElement(Button, { variant: 'secondary' }, 'Play'));
    expect(markup).toContain('type="button"');
    expect(markup).toContain('f4t-button--secondary');
    expect(markup).toContain('Play');
  });

  it('supports semantic panel elements and status tones', () => {
    const panel = renderToString(createElement(Panel, { as: 'article' }, 'Game'));
    const badge = renderToString(createElement(StatusBadge, { tone: 'positive' }, 'Connected'));
    expect(panel).toContain('<article');
    expect(badge).toContain('f4t-status-badge--positive');
  });
});
