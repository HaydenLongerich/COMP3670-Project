import { useEffect, useState } from 'react';
import type { ProfileStats } from '@group22/shared';

/** Your stats from the server, loaded when the page opens. null until they arrive. */
export function useProfileStats(signedIn: boolean) {
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    fetch('/api/profile')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<ProfileStats>;
      })
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [signedIn]);

  return { stats, error };
}
