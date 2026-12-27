import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Switch } from './Switch';

describe('Switch', () => {
  it('renders a native checkbox with switch semantics and a visible label', () => {
    const markup = renderToString(createElement(Switch, {
      name: 'sound-effects',
      defaultChecked: true,
      label: 'Sound effects',
    }));

    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain('role="switch"');
    expect(markup).toContain('name="sound-effects"');
    expect(markup).toContain('checked=""');
    expect(markup).toContain('>Sound effects</span>');
  });

  it('connects its description to the switch for assistive technology', () => {
    const markup = renderToString(createElement(Switch, {
      id: 'notifications',
      label: 'Notifications',
      description: 'Receive updates about your games.',
    }));

    expect(markup).toContain('id="notifications"');
    expect(markup).toContain('aria-describedby="notifications-description"');
    expect(markup).toContain('id="notifications-description"');
    expect(markup).toContain('Receive updates about your games.');
  });

  it('preserves disabled and caller-provided accessible description attributes', () => {
    const markup = renderToString(createElement(Switch, {
      disabled: true,
      'aria-label': 'Enable sound',
      'aria-describedby': 'sound-help',
      description: 'Play game sounds.',
    }));

    expect(markup).toContain('disabled=""');
    expect(markup).toContain('aria-label="Enable sound"');
    expect(markup).toContain('aria-describedby="sound-help');
    expect(markup).toContain('Play game sounds.');
  });
});
