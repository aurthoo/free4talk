import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ToastProvider, useToast } from './Toast';

describe('shared toast notifications', () => {
  it('renders children and an accessible notification region', () => {
    const markup = renderToString(
      createElement(ToastProvider, null, createElement('main', null, 'Game content')),
    );

    expect(markup).toContain('<main>Game content</main>');
    expect(markup).toContain('aria-label="Notifications"');
    expect(markup).toContain('f4t-toast-viewport--bottom-right');
    expect(markup).toContain('<ol class="f4t-toast-viewport__list"></ol>');
  });

  it('supports responsive viewport placement and caller classes', () => {
    const markup = renderToString(
      createElement(ToastProvider, { position: 'top-center', className: 'room-notifications', children: 'Room' }),
    );

    expect(markup).toContain('f4t-toast-viewport--top-center');
    expect(markup).toContain('room-notifications');
  });

  it('throws a clear error when the hook is used outside its provider', () => {
    function Consumer() {
      useToast();
      return null;
    }

    expect(() => renderToString(createElement(Consumer))).toThrow(
      'useToast must be used within a ToastProvider',
    );
  });
});
