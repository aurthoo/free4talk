import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppErrorFallback } from './AppErrorBoundary';

describe('AppErrorFallback', () => {
  it('renders an accessible recovery action without exposing error details', () => {
    const markup = renderToString(createElement(AppErrorFallback));

    expect(markup).toContain('role="alert"');
    expect(markup).toContain('Something went wrong');
    expect(markup).toContain('Reload application');
    expect(markup).not.toContain('stack');
  });
});
