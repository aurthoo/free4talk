import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('combines strings, arrays, and conditional object values', () => {
    expect(cn('flex', ['items-center', 'gap-2'], { hidden: false, block: true })).toBe(
      'flex items-center gap-2 block',
    );
  });

  it('resolves conflicting Tailwind utilities with later values winning', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
    expect(cn('h-8 w-8', 'size-10')).toBe('size-10');
  });

  it('preserves distinct responsive and state variants', () => {
    expect(cn('p-2 md:p-4', 'hover:bg-surface')).toBe('p-2 md:p-4 hover:bg-surface');
  });

  it('handles empty and falsy values', () => {
    expect(cn(undefined, null, false, '', 'text-sm')).toBe('text-sm');
  });
});
