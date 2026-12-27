import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Input } from './Input';
import { Textarea } from './Textarea';

describe('shared form controls', () => {
  it('renders a text input with stable sizing and caller attributes', () => {
    const markup = renderToString(createElement(Input, {
      name: 'nickname',
      placeholder: 'Your nickname',
      size: 'large',
    }));
    expect(markup).toContain('type="text"');
    expect(markup).toContain('name="nickname"');
    expect(markup).toContain('f4t-input--large');
    expect(markup).toContain('placeholder="Your nickname"');
  });

  it('exposes invalid state to assistive technology', () => {
    const input = renderToString(createElement(Input, { invalid: true, 'aria-describedby': 'name-error' }));
    const textarea = renderToString(createElement(Textarea, { invalid: true, rows: 4 }));
    expect(input).toContain('aria-invalid="true"');
    expect(input).toContain('aria-describedby="name-error"');
    expect(textarea).toContain('aria-invalid="true"');
    expect(textarea).toContain('data-invalid="true"');
  });

  it('supports disabled and required form controls', () => {
    const input = renderToString(createElement(Input, { disabled: true, required: true }));
    const textarea = renderToString(createElement(Textarea, { disabled: true, required: true }));
    expect(input).toContain('disabled=""');
    expect(input).toContain('required=""');
    expect(textarea).toContain('disabled=""');
    expect(textarea).toContain('required=""');
  });
});
