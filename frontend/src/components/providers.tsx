"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityProvider } from "@/context/ActivityContext";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,       // 1 menit — tidak refetch saat re-focus
            gcTime: 5 * 60 * 1000,      // 5 menit cache di memory setelah unused
            retry: 1,
            refetchOnWindowFocus: false, // Tidak refetch setiap kali tab di-focus
            refetchOnReconnect: true,    // Refetch kalau koneksi kembali
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ActivityProvider 
        enabled={true} 
        idleTimeout={2000}
        debug={false} // Set true untuk debug
      >
        {children}
      </ActivityProvider>
    </QueryClientProvider>
  );
}
