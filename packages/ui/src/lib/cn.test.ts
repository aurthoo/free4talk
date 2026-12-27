import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('joins string and numeric class names', () => {
    expect(cn('button', 'button-primary', 2)).toBe('button button-primary 2');
  });

  it('ignores false and nullish values', () => {
    expect(cn('button', false, null, undefined, '')).toBe('button');
  });

  it('supports conditional object classes', () => {
    expect(cn('button', { active: true, disabled: false })).toBe('button active');
  });

  it('flattens nested arrays', () => {
    expect(cn(['button', ['primary', false]], { compact: true })).toBe('button primary compact');
  });
});
