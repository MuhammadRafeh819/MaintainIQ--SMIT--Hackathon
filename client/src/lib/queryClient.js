import { QueryClient } from '@tanstack/react-query';

// Server-state cache: loading/error/refetch handling for API data.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
