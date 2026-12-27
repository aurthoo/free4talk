import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './Accordion';

describe('shared accordion', () => {
  it('connects trigger and panel with accessible relationships', () => {
    const markup = renderToString(createElement(Accordion, { defaultValue: 'rules' },
      createElement(AccordionItem, { value: 'rules' },
        createElement(AccordionTrigger, null, 'Rules'),
        createElement(AccordionContent, null, 'Room rules'),
      ),
    ));
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('aria-controls=');
    expect(markup).toContain('role="region"');
    expect(markup).toContain('Room rules');
  });

  it('renders closed panels hidden and disabled triggers', () => {
    const markup = renderToString(createElement(Accordion, null,
      createElement(AccordionItem, { value: 'help', disabled: true },
        createElement(AccordionTrigger, null, 'Help'),
        createElement(AccordionContent, null, 'Details'),
      ),
    ));
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain('disabled=""');
    expect(markup).toContain('hidden=""');
  });

  it('supports multiple open values', () => {
    const markup = renderToString(createElement(Accordion, { type: 'multiple', defaultValue: ['one', 'two'] },
      ...['one', 'two'].map((value) => createElement(AccordionItem, { value, key: value },
        createElement(AccordionTrigger, null, value),
        createElement(AccordionContent, null, value),
      )),
    ));
    expect(markup.match(/aria-expanded="true"/g)).toHaveLength(2);
  });

  it('throws when compound parts are used outside their root', () => {
    expect(() => renderToString(createElement(AccordionTrigger, null, 'Orphan'))).toThrow(/within Accordion/);
  });
});
