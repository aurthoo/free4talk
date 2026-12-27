import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Popover, PopoverContent, PopoverTrigger } from './Popover';

describe('shared popover', () => {
  it('renders an accessible trigger and omits closed content', () => {
    const markup = renderToString(createElement(Popover, null,
      createElement(PopoverTrigger, null, 'More actions'),
      createElement(PopoverContent, null, 'Action details'),
    ));
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('Action details');
  });

  it('renders content when initially open and supports alignment', () => {
    const markup = renderToString(createElement(Popover, { defaultOpen: true },
      createElement(PopoverTrigger, null, 'Details'),
      createElement(PopoverContent, { align: 'end' }, 'Popover details'),
    ));
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('data-align="end"');
    expect(markup).toContain('Popover details');
  });

  it('throws when compound parts are used outside their root', () => {
    expect(() => renderToString(createElement(PopoverTrigger, null, 'Orphan'))).toThrow(/within Popover/);
  });
});
