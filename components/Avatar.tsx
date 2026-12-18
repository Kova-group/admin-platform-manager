'use client';

import { useState } from 'react';
import { initials } from '@/lib/format';

interface AvatarProps {
  url?: string | null;
  name: string;
  className?: string;
}

/** Avatar with initials fallback. Only https URLs are rendered (same rule as
 * the legacy reports UI) so a stored non-https value can't inject markup. */
export function Avatar({ url, name, className }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImage = typeof url === 'string' && /^https:\/\//i.test(url) && !failed;

  if (!showImage) {
    return (
      <span className={`avatar-fallback ${className ?? 'entity-avatar'}`} aria-hidden="true">
        {initials(name)}
      </span>
    );
  }
  return (
    // Plain <img>: static-export build has no image optimizer; backend media
    // URLs are user-controlled sizes, lazy-loaded below the fold.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={name}
      loading="lazy"
      decoding="async"
      className={className ?? 'entity-avatar'}
      onError={() => setFailed(true)}
    />
  );
}
