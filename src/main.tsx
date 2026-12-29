import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/inter'; // self-hosted font, bundled by Vite (no Google Fonts)
import './index.css';
import { ToastProvider } from './lib/ui';
import { AuthProvider } from './app/auth';
import { router } from './app/router';
import { loadAppConfig } from './lib/shared';
import { enableRemote } from './lib/api-client/remote';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: (n, err) => n < 1 && !(err as { status?: number }).status, refetchOnWindowFocus: false } },
});

// API address: "apiBaseUrl" in app-config.json when present (changeable after deploy), else VITE_API_BASE_URL from .env.
// Set → every staff call goes to the real backend (Staff_Portal_Backend); empty → in-browser mock.
void loadAppConfig()
  .then(async (cfg) => {
    const apiBaseUrl = (cfg.apiBaseUrl ?? import.meta.env.VITE_API_BASE_URL ?? '').trim();
    if (apiBaseUrl) await enableRemote(apiBaseUrl).catch((e) => console.error('Staff API not reachable', e));
  })
  .finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
));
