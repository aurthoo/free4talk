export type ClassDictionary = Record<string, boolean | null | undefined>;
export type ClassArray = ClassValue[];
export type ClassValue = string | number | ClassDictionary | ClassArray | boolean | null | undefined;

/**
 * Compose conditional class names without adding a runtime dependency.
 *
 * This mirrors the input ergonomics of shadcn/ui's cn() helper. Tailwind
 * conflict resolution can be layered in once the Tailwind toolchain is added.
 */
export function cn(...values: ClassValue[]): string {
  const classes: string[] = [];

  const append = (value: ClassValue): void => {
    if (!value) return;

    if (typeof value === 'string' || typeof value === 'number') {
      classes.push(String(value));
      return;
    }

    if (Array.isArray(value)) {
      value.forEach(append);
      return;
    }

    if (typeof value === 'object') {
      Object.entries(value).forEach(([name, enabled]) => {
        if (enabled) classes.push(name);
      });
    }
  };

  values.forEach(append);
  return classes.join(' ');
}
