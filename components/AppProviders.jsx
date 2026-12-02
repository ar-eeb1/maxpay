"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "next-auth/react";
import { useState } from "react";
import { Provider as ReduxProvider } from "react-redux";
import { store } from "@/lib/store";
import NativeBackHandler from "./NativeBackHandler";

export default function AppProviders({ children }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <SessionProvider>
      <ReduxProvider store={store}>
        <QueryClientProvider client={queryClient}>
          {children}
          <NativeBackHandler />
        </QueryClientProvider>
      </ReduxProvider>
    </SessionProvider>
  );
}
