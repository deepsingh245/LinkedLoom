'use client';

import dynamic from 'next/dynamic';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/query/query-client';

/**
 * Query devtools only in local development. Set NEXT_PUBLIC_HIDE_DEV_TOOLS=true to hide them on a dev server
 * that other people can open (e.g. through an ngrok tunnel). Production builds never include them.
 */
const SHOW_DEVTOOLS = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_HIDE_DEV_TOOLS !== 'true';
const ReactQueryDevtools = SHOW_DEVTOOLS
  ? dynamic(() => import('@tanstack/react-query-devtools').then((mod) => mod.ReactQueryDevtools), { ssr: false })
  : () => null;

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
