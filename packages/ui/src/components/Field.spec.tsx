import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Field, FieldDescription, FieldError, FieldLabel } from './Field';

describe('shared field composition', () => {
  it('renders a semantic label with a required indicator', () => {
    const markup = renderToString(createElement(FieldLabel, { htmlFor: 'nickname', required: true }, 'Nickname'));
    expect(markup).toContain('for="nickname"');
    expect(markup).toContain('Nickname');
    expect(markup).toContain('aria-hidden="true"');
  });

  it('renders help text and an announced validation message', () => {
    const description = renderToString(createElement(FieldDescription, { id: 'nickname-help' }, 'Visible to other players'));
    const error = renderToString(createElement(FieldError, { id: 'nickname-error' }, 'Nickname is required'));
    expect(description).toContain('id="nickname-help"');
    expect(error).toContain('role="alert"');
    expect(error).toContain('aria-live="polite"');
    expect(error).toContain('Nickname is required');
  });

  it('omits an empty error and supports caller classes on the field wrapper', () => {
    expect(renderToString(createElement(FieldError, null))).toBe('');
    expect(renderToString(createElement(Field, { className: 'custom-field' }))).toContain('custom-field');
  });
});
