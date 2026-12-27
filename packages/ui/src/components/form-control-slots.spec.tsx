import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Checkbox } from './Checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from './Field';
import { Input } from './Input';
import { Radio } from './Radio';
import { Select } from './Select';
import { Switch } from './Switch';
import { Textarea } from './Textarea';

describe('form control composition slots', () => {
  it('exposes stable slots and invalid state for input controls', () => {
    const input = renderToString(createElement(Input, { invalid: true, 'aria-describedby': 'input-error' }));
    const textarea = renderToString(createElement(Textarea, { invalid: true }));
    const select = renderToString(createElement(Select, { invalid: true }));
    const checkbox = renderToString(createElement(Checkbox, { invalid: true }));
    const radio = renderToString(createElement(Radio, { invalid: true }));

    for (const [markup, slot] of [
      [input, 'input'],
      [textarea, 'textarea'],
      [select, 'select'],
      [checkbox, 'checkbox'],
      [radio, 'radio'],
    ]) {
      expect(markup).toContain(`data-slot="${slot}"`);
      expect(markup).toContain('aria-invalid="true"');
      expect(markup).toContain('data-invalid="true"');
    }
    expect(input).toContain('aria-describedby="input-error"');
  });

  it('exposes semantic slots for field composition', () => {
    const field = renderToString(createElement(Field, null));
    const label = renderToString(createElement(FieldLabel, { htmlFor: 'email' }, 'Email'));
    const description = renderToString(createElement(FieldDescription, null, 'Used for account updates'));
    const error = renderToString(createElement(FieldError, null, 'Enter a valid email'));

    expect(field).toContain('data-slot="field"');
    expect(label).toContain('data-slot="field-label"');
    expect(description).toContain('data-slot="field-description"');
    expect(error).toContain('data-slot="field-error"');
  });

  it('keeps switch semantics, label, description and slot hooks', () => {
    const markup = renderToString(
      createElement(Switch, { id: 'sound', label: 'Sound effects', description: 'Play game sounds' }),
    );

    expect(markup).toContain('data-slot="switch-field"');
    expect(markup).toContain('data-slot="switch"');
    expect(markup).toContain('role="switch"');
    expect(markup).toContain('aria-describedby="sound-description"');
    expect(markup).toContain('Sound effects');
    expect(markup).toContain('Play game sounds');
  });
});
