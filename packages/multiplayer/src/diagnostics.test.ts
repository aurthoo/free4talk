import { describe, expect, it, vi } from 'vitest';
import { createMultiplayerDiagnosticReporter } from './diagnostics';

describe('multiplayer diagnostic reporter', () => {
  it('keeps a bounded event history and notifies subscribers', () => {
    const reporter = createMultiplayerDiagnosticReporter({ maxEvents: 2, now: () => 123 });
    const listener = vi.fn();
    reporter.subscribe(listener);

    reporter.report({ code: 'session.snapshot_requested', level: 'info', details: { attempt: 1 } });
    reporter.report({ code: 'session.snapshot_retry', level: 'warning', details: { attempt: 2 } });
    reporter.report({ code: 'session.snapshot_timeout', level: 'error', details: { attempts: 3 } });

    expect(reporter.getEvents()).toHaveLength(2);
    expect(reporter.getEvents().map((event) => event.code)).toEqual([
      'session.snapshot_retry',
      'session.snapshot_timeout',
    ]);
    expect(reporter.getEvents()[1]).toMatchObject({ id: 3, at: 123, level: 'error' });
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('sanitizes details and never retains arbitrary payloads or identifiers', () => {
    const reporter = createMultiplayerDiagnosticReporter({ now: () => 10 });
    reporter.report({
      code: 'transport.message_rejected',
      level: 'warning',
      details: {
        reason: 'invalid_envelope',
        count: 2,
        enabled: true,
        participantId: 'private-player-id',
        payload: { secret: 'not allowed' },
        longText: 'x'.repeat(200),
      },
    });

    expect(reporter.getEvents()[0]).toEqual({
      id: 1,
      code: 'transport.message_rejected',
      level: 'warning',
      at: 10,
      details: {
        reason: 'invalid_envelope',
        count: 2,
        enabled: true,
        longText: 'x'.repeat(80),
      },
    });
  });

  it('supports clear, unsubscribe, and disposal', () => {
    const reporter = createMultiplayerDiagnosticReporter();
    const listener = vi.fn();
    const unsubscribe = reporter.subscribe(listener);
    reporter.report({ code: 'session.disposed', level: 'info' });
    unsubscribe();
    reporter.clear();
    expect(reporter.getEvents()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(1);
    reporter.report({ code: 'session.disposed', level: 'info' });
    expect(reporter.getEvents()).toHaveLength(1);
    reporter.dispose();
    expect(reporter.getEvents()).toEqual([]);
    reporter.report({ code: 'session.disposed', level: 'info' });
    expect(reporter.getEvents()).toEqual([]);
  });
});
