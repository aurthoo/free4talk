import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tooltip } from './Tooltip';

describe('shared tooltip', () => {
  it('associates concise descriptive content with its trigger', () => {
    const markup = renderToString(
      createElement(Tooltip, {
        content: 'Copy room link',
        children: createElement('button', null, 'Copy'),
      }),
    );

    expect(markup).toMatch(/<button[^>]*aria-describedby=/);
    expect(markup).toContain('role="tooltip"');
    expect(markup).toContain('Copy room link');
    expect(markup).toMatch(/<button[^>]*aria-describedby="[^"]+"[^>]*>Copy<\/button>/);
  });

  it('supports caller classes without changing the tooltip semantics', () => {
    const markup = renderToString(
      createElement(Tooltip, {
        content: 'More information',
        className: 'custom-wrapper',
        contentClassName: 'custom-content',
        children: createElement('button', null, 'Info'),
      }),
    );

    expect(markup).toContain('custom-wrapper');
    expect(markup).toContain('custom-content');
    expect(markup).toContain('role="tooltip"');
  });
});
