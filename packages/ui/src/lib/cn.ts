import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export type { ClassValue } from 'clsx';
export type ClassDictionary = Record<string, boolean | null | undefined>;
export type ClassArray = ClassValue[];

/**
 * Compose conditional class names and resolve conflicting Tailwind utilities.
 * This follows the class composition convention used by shadcn/ui.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
