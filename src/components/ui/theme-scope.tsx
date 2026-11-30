import type { CSSProperties, ReactNode } from 'react';
import { resolveTheme, themeVariables } from '@/design/tokens';
import styles from './ui.module.css';

export interface ThemeScopeProps {
  theme: string;
  className?: string;
  children: ReactNode;
}

/**
 * Aplica um tema por escopo. O álbum público inteiro vive dentro de um
 * ThemeScope; o laboratório usa um por cartão para comparar lado a lado.
 */
export function ThemeScope({ theme, className, children }: ThemeScopeProps) {
  const resolved = resolveTheme(theme);
  const classes = [styles.themeScope, className].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      data-theme={resolved.key}
      data-color-scheme={resolved.colorScheme}
      style={
        {
          ...themeVariables(resolved),
          colorScheme: resolved.colorScheme,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}
