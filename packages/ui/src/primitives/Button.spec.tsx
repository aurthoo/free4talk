import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('exposes a stable slot and composes caller utility classes', () => {
    const markup = renderToStaticMarkup(
      <Button className="px-2 px-4" variant="secondary">Save</Button>,
    );

    expect(markup).toContain('data-slot="button"');
    expect(markup).toContain('f4t-button--secondary');
    expect(markup).toContain('px-4');
    expect(markup).not.toContain('px-2');
    expect(markup).toContain('type="button"');
  });

  it('allows an explicit button type', () => {
    const markup = renderToStaticMarkup(<Button type="submit">Submit</Button>);
    expect(markup).toContain('type="submit"');
  });
});
