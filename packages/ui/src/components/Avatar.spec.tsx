import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Avatar } from './Avatar';

describe('shared avatar', () => {
  it('renders an accessible image with decorative image alt text', () => {
    const markup = renderToString(createElement(Avatar, {
      src: '/avatars/player.png',
      alt: 'Alex Morgan',
    }));

    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="Alex Morgan"');
    expect(markup).toContain('src="/avatars/player.png"');
    expect(markup).toContain('alt=""');
    expect(markup).toContain('loading="lazy"');
  });

  it('renders initials when no image source is provided', () => {
    const markup = renderToString(createElement(Avatar, { alt: 'Alex Morgan' }));

    expect(markup).toContain('f4t-avatar__fallback');
    expect(markup).toContain('>AM</span>');
    expect(markup).toContain('aria-label="Alex Morgan"');
  });

  it('supports custom fallback content, size, and classes', () => {
    const markup = renderToString(createElement(Avatar, {
      alt: 'Player',
      fallback: 'P',
      size: 'xlarge',
      className: 'custom-avatar',
      imageClassName: 'custom-image',
    }));

    expect(markup).toContain('f4t-avatar--xlarge');
    expect(markup).toContain('custom-avatar');
    expect(markup).toContain('>P</span>');
  });

  it('allows a decorative avatar without an accessible name', () => {
    const markup = renderToString(createElement(Avatar, { alt: '' }));

    expect(markup).not.toContain('role="img"');
    expect(markup).toContain('>?</span>');
  });
});
