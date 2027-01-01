import { QueryClient } from "@tanstack/react-query";
import { AppError } from "@/core/errors/AppError";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (failureCount, error) => {
        if (
          error instanceof AppError &&
          error.statusCode >= 400 &&
          error.statusCode < 500
        )
          return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});
