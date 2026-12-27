import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Checkbox } from './Checkbox';
import { Radio } from './Radio';
import { RadioGroup } from './RadioGroup';
import { Select } from './Select';

describe('shared selection controls', () => {
  it('preserves native select attributes and options', () => {
    const markup = renderToString(createElement(Select, { name: 'game', required: true, invalid: true }, createElement('option', { value: 'chess' }, 'Chess')));
    expect(markup).toContain('name="game"');
    expect(markup).toContain('required=""');
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('value="chess"');
  });

  it('renders an accessible native checkbox', () => {
    const markup = renderToString(createElement(Checkbox, { name: 'remember', checked: true, readOnly: true, invalid: true }));
    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain('checked=""');
    expect(markup).toContain('aria-invalid="true"');
  });

  it('composes a semantic radio fieldset with native radio controls', () => {
    const markup = renderToString(createElement(RadioGroup, { 'aria-label': 'Piece color' }, createElement(Radio, { name: 'color', value: 'white' })));
    expect(markup).toContain('<fieldset');
    expect(markup).toContain('aria-label="Piece color"');
    expect(markup).toContain('type="radio"');
    expect(markup).toContain('name="color"');
  });
});
