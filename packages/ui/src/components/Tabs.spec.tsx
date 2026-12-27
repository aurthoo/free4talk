import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs';

describe('shared tabs', () => {
  it('connects tab triggers to panels and marks the selected tab', () => {
    const markup = renderToString(
      createElement(Tabs, { defaultValue: 'overview', id: 'profile-tabs' },
        createElement(TabsList, { 'aria-label': 'Profile sections' },
          createElement(TabsTrigger, { value: 'overview' }, 'Overview'),
          createElement(TabsTrigger, { value: 'activity' }, 'Activity'),
        ),
        createElement(TabsContent, { value: 'overview' }, 'Overview content'),
        createElement(TabsContent, { value: 'activity' }, 'Activity content'),
      ),
    );

    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('aria-label="Profile sections"');
    expect(markup).toContain('aria-selected="true"');
    expect(markup).toContain('aria-selected="false"');
    expect(markup).toContain('role="tabpanel"');
    expect(markup).toContain('aria-labelledby="profile-tabs-tab-overview"');
    expect(markup).not.toContain('id="profile-tabs-panel-overview" hidden=""');
    expect(markup).toContain('id="profile-tabs-panel-activity" aria-labelledby="profile-tabs-tab-activity" tabindex="0" hidden=""');
  });

  it('supports controlled values and vertical orientation', () => {
    const onValueChange = vi.fn();
    const markup = renderToString(
      createElement(Tabs, { value: 'settings', defaultValue: 'overview', onValueChange, orientation: 'vertical' },
        createElement(TabsList, null,
          createElement(TabsTrigger, { value: 'settings' }, 'Settings'),
        ),
        createElement(TabsContent, { value: 'settings' }, 'Settings content'),
      ),
    );

    expect(markup).toContain('f4t-tabs--vertical');
    expect(markup).toContain('aria-orientation="vertical"');
    expect(markup).toContain('aria-selected="true"');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('requires compound components to be nested inside Tabs', () => {
    expect(() => renderToString(createElement(TabsList))).toThrow('TabsList must be used within Tabs');
  });
});
