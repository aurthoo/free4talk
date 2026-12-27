import { useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export type AvatarSize = 'small' | 'medium' | 'large' | 'xlarge';

export interface AvatarProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  src?: string;
  alt: string;
  fallback?: ReactNode;
  size?: AvatarSize;
  imageClassName?: string;
}

function initialsFromLabel(label: string): string {
  const parts = label.trim().split(/\\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0] ?? '';
  const last = parts[parts.length - 1] ?? first;
  if (!first) return '?';
  return parts.length === 1
    ? first.slice(0, 2).toUpperCase()
    : `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function Avatar({
  src,
  alt,
  fallback,
  size = 'medium',
  className,
  imageClassName,
  ...props
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <span
      {...props}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      className={cn('f4t-avatar', `f4t-avatar--${size}`, className)}
    >
      {showImage ? (
        <img
          className={cn('f4t-avatar__image', imageClassName)}
          src={src}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span className="f4t-avatar__fallback" aria-hidden="true">
          {fallback ?? initialsFromLabel(alt)}
        </span>
      )}
    </span>
  );
}
