import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

describe('shared dialog', () => {
  it('renders a named dialog with its optional description relationship', () => {
    const markup = renderToString(
      createElement(Dialog, {
        open: false,
        onOpenChange: vi.fn(),
        title: 'Leave game?',
        description: 'Your current session will end.',
      }, 'Are you sure?'),
    );

    expect(markup).toContain('<dialog');
    expect(markup).toContain('aria-labelledby=');
    expect(markup).toContain('aria-describedby=');
    expect(markup).toContain('Leave game?');
    expect(markup).toContain('Your current session will end.');
    expect(markup).toContain('Are you sure?');
    expect(markup).not.toContain(' open=""');
  });

  it('supports a title without a description', () => {
    const markup = renderToString(
      createElement(Dialog, { open: false, onOpenChange: vi.fn(), title: 'Game settings' }),
    );

    expect(markup).toContain('Game settings');
    expect(markup).not.toContain('aria-describedby=');
  });

  it('renders caller-provided classes', () => {
    const markup = renderToString(
      createElement(Dialog, {
        open: false,
        onOpenChange: vi.fn(),
        title: 'Settings',
        className: 'custom-dialog',
      }),
    );

    expect(markup).toContain('custom-dialog');
  });
});
