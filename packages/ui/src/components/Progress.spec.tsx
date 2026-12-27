import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Progress } from './Progress';

describe('shared progress indicator', () => {
  it('renders a determinate progress bar with normalized values', () => {
    const markup = renderToString(createElement(Progress, {
      value: 35,
      max: 70,
      label: 'Upload progress',
    }));

    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-label="Upload progress"');
    expect(markup).toContain('aria-valuemin="0"');
    expect(markup).toContain('aria-valuemax="70"');
    expect(markup).toContain('aria-valuenow="35"');
    expect(markup).toContain('style="width:50%"');
  });

  it('renders an indeterminate progress bar without a current value', () => {
    const markup = renderToString(createElement(Progress, { 'aria-label': 'Loading game' }));

    expect(markup).toContain('f4t-progress--indeterminate');
    expect(markup).toContain('aria-label="Loading game"');
    expect(markup).not.toContain('aria-valuenow=');
  });

  it('clamps values and safely handles invalid maximum values', () => {
    const markup = renderToString(createElement(Progress, { value: 120, max: 0 }));

    expect(markup).toContain('aria-valuemax="100"');
    expect(markup).toContain('aria-valuenow="100"');
    expect(markup).toContain('style="width:100%"');
  });

  it('supports size and custom classes', () => {
    const markup = renderToString(createElement(Progress, {
      value: 25,
      size: 'large',
      className: 'custom-progress',
      indicatorClassName: 'custom-indicator',
    }));

    expect(markup).toContain('f4t-progress--large');
    expect(markup).toContain('custom-progress');
    expect(markup).toContain('custom-indicator');
  });
});
