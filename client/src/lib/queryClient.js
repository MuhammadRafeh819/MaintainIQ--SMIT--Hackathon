import { QueryClient } from '@tanstack/react-query';

// Server-state cache: loading/error/refetch handling for API data.
// Short staleTime + refetch on focus: this is an operations tool, so
// a queue someone else just changed must not look frozen for 30s.
// 5s still dedupes bursts of mounts/navigation within a screen flow.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});
