import { createTheme, type Theme } from '@mui/material/styles';

/**
 * MUI themes aligned to the Cedar7 design-token system.
 * Kept intentionally neutral — the bold visual work lives in Tailwind + primitives.
 * MUI is now only used for form primitives (TextField, Autocomplete, Dialog).
 */
function build(mode: 'light' | 'dark'): Theme {
  const isDark = mode === 'dark';
  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? '#34d399' : '#10b981',
        contrastText: isDark ? '#061511' : '#ffffff',
      },
      secondary: { main: isDark ? '#a1a1aa' : '#52525b' },
      background: {
        default: isDark ? '#0a0a0c' : '#fafafa',
        paper: isDark ? '#18181b' : '#ffffff',
      },
      text: {
        primary: isDark ? '#f0f0f5' : '#18181b',
        secondary: isDark ? '#a1a1aa' : '#52525b',
      },
      divider: isDark ? '#27272d' : '#e4e4e7',
    },
    typography: {
      fontFamily: '"Geist", ui-sans-serif, system-ui, sans-serif',
      h4: { fontWeight: 700, letterSpacing: '-0.02em' },
      h5: { fontWeight: 600, letterSpacing: '-0.015em' },
      h6: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 500 },
    },
    shape: { borderRadius: 8 },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? '#121215' : '#ffffff',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: 'none' },
        },
      },
    },
  });
}

export const lightTheme = build('light');
export const darkTheme = build('dark');
// Kept for backward compat with existing imports.
export const theme = lightTheme;
