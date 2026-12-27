import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Alert, AlertDescription, AlertTitle } from './Alert';

describe('shared alert', () => {
  it('renders a status announcement with composable title and description', () => {
    const markup = renderToString(
      createElement(
        Alert,
        { variant: 'info' },
        createElement(AlertTitle, null, 'Room connected'),
        createElement(AlertDescription, null, 'Your game is ready to play.'),
      ),
    );

    expect(markup).toContain('role="status"');
    expect(markup).toContain('f4t-alert--info');
    expect(markup).toContain('<h5 class="f4t-alert__title">Room connected</h5>');
    expect(markup).toContain('Your game is ready to play.');
  });

  it('uses an assertive alert role for destructive messages', () => {
    const markup = renderToString(
      createElement(Alert, { variant: 'destructive' }, 'Connection lost'),
    );

    expect(markup).toContain('role="alert"');
    expect(markup).toContain('f4t-alert--destructive');
  });

  it('allows an explicit role and caller classes', () => {
    const markup = renderToString(
      createElement(Alert, { role: 'status', className: 'custom-alert' }, 'Saved'),
    );

    expect(markup).toContain('role="status"');
    expect(markup).toContain('custom-alert');
  });
});
