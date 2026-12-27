import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './Skeleton';

describe('shared skeleton', () => {
  it('renders an aria-hidden rectangular placeholder by default', () => {
    const markup = renderToString(createElement(Skeleton));
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('f4t-skeleton--rectangular');
  });

  it('supports text and circular variants with explicit dimensions', () => {
    const text = renderToString(createElement(Skeleton, { variant: 'text', width: '12rem' }));
    const circle = renderToString(createElement(Skeleton, { variant: 'circular', width: 40, height: 40 }));
    expect(text).toContain('f4t-skeleton--text');
    expect(text).toContain('width:12rem');
    expect(circle).toContain('f4t-skeleton--circular');
    expect(circle).toContain('width:40px');
    expect(circle).toContain('height:40px');
  });

  it('preserves caller styles and classes', () => {
    const markup = renderToString(createElement(Skeleton, {
      className: 'custom-placeholder',
      style: { marginTop: 8 },
    }));
    expect(markup).toContain('custom-placeholder');
    expect(markup).toContain('margin-top:8px');
  });
});
