import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DropdownMenu } from './DropdownMenu';

describe('shared dropdown menu', () => {
  it('renders a named menu button with menu relationships when open', () => {
    const markup = renderToString(createElement(DropdownMenu, {
      label: 'Game options',
      open: true,
      onOpenChange: vi.fn(),
      items: [
        { label: 'Restart game', onSelect: vi.fn() },
        { label: 'Leave room', onSelect: vi.fn(), destructive: true },
      ],
    }));

    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('role="menu"');
    expect(markup).toContain('aria-label="Game options"');
    expect(markup).toContain('role="menuitem"');
    expect(markup).toContain('Restart game');
    expect(markup).toContain('Leave room');
    expect(markup).toContain('f4t-dropdown-menu__item--destructive');
  });

  it('connects the trigger to the rendered menu and handles an empty action list', () => {
    const markup = renderToString(createElement(DropdownMenu, {
      label: 'Empty actions',
      open: true,
      items: [],
    }));
    const triggerId = markup.match(/aria-controls="([^"]+)"/)?.[1];

    expect(triggerId).toBeTruthy();
    expect(markup).toContain(`id="${triggerId}"`);
    expect(markup).toContain('role="menu"');
  });

  it('keeps the menu closed by default and supports disabled actions', () => {
    const markup = renderToString(createElement(DropdownMenu, {
      label: 'More',
      items: [{ label: 'Unavailable', onSelect: vi.fn(), disabled: true }],
    }));

    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('role="menu"');
  });

  it('supports caller classes and start alignment', () => {
    const markup = renderToString(createElement(DropdownMenu, {
      label: 'Actions',
      open: true,
      items: [{ label: 'Edit', onSelect: vi.fn() }],
      className: 'custom-root',
      menuClassName: 'custom-menu',
      align: 'start',
    }));

    expect(markup).toContain('custom-root');
    expect(markup).toContain('custom-menu');
    expect(markup).toContain('f4t-dropdown-menu__content--start');
  });
});
