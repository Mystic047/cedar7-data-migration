import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider as MuiThemeProvider, CssBaseline } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/auth/AuthProvider';
import { lightTheme, darkTheme } from '@/theme/mui-theme';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import App from '@/App';
import '@/index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

function MuiBridge({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <MuiThemeProvider theme={theme === 'dark' ? darkTheme : lightTheme}>
      <CssBaseline />
      {children}
    </MuiThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <MuiBridge>
          <AuthProvider>
            <QueryClientProvider client={queryClient}>
              <App />
              <Toaster
                position="bottom-right"
                richColors
                closeButton
                theme="system"
                toastOptions={{
                  style: {
                    fontFamily: 'Geist, ui-sans-serif, system-ui, sans-serif',
                  },
                }}
              />
            </QueryClientProvider>
          </AuthProvider>
        </MuiBridge>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
