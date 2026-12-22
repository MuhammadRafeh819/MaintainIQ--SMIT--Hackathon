import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api.js';
import { setAppTimezone } from './constants.js';

// Public organisation settings (org name, public message, timezone).
// One shared queryKey everywhere so AppShell, labels and the public
// pages all read the same cache entry. Side effect: applies the
// organisation timezone so formatDate renders in campus time app-wide.
export function usePublicSettings() {
  const query = useQuery({
    queryKey: ['settings-public'],
    queryFn: () => api.get('/settings/public'),
    staleTime: 300_000,
  });

  const timezone = query.data?.timezone;
  useEffect(() => {
    if (timezone) setAppTimezone(timezone);
  }, [timezone]);

  return query;
}
