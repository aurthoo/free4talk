import { describe, expect, it } from 'vitest';
import { resolveGameDestination } from './app-config';

describe('resolveGameDestination', () => {
  it('allows HTTPS deployment URLs and normalizes them', () => {
    expect(resolveGameDestination('https://games.example.com/tic-tac-toe')).toBe(
      'https://games.example.com/tic-tac-toe',
    );
  });

  it('allows localhost HTTP for local development', () => {
    expect(resolveGameDestination('http://localhost:5173')).toBe('http://localhost:5173/');
  });

  it('returns undefined for an unset optional destination', () => {
    expect(resolveGameDestination(undefined)).toBeUndefined();
    expect(resolveGameDestination('  ')).toBeUndefined();
  });

  it.each([
    'not-a-url',
    'http://games.example.com',
    'javascript:alert(1)',
    'https://user:pass@games.example.com',
    'https://games.example.com/?token=secret',
    'https://games.example.com/#fragment',
  ])('rejects unsafe or malformed destination %s', (value) => {
    expect(() => resolveGameDestination(value)).toThrow();
  });
});
