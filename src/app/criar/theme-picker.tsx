'use client';

import { THEME_LIST } from '@/design/tokens';
import styles from './wizard.module.css';

export interface ThemePickerProps {
  value: string;
  onChange: (key: string) => void;
  legend?: string;
}

export function ThemePicker({ value, onChange, legend = 'Tema' }: ThemePickerProps) {
  return (
    <div role="radiogroup" aria-labelledby="theme-picker-label">
      <p id="theme-picker-label" className={styles.panelTitle}>
        {legend}
      </p>
      <div className={styles.themeGrid}>
        {THEME_LIST.map((theme) => {
          const selected = value === theme.key;
          return (
            <label
              key={theme.key}
              className={[styles.themeCard, selected ? styles.themeCardSelected : '']
                .filter(Boolean)
                .join(' ')}
            >
              <input
                className={styles.themeInput}
                type="radio"
                name="wizard-theme"
                value={theme.key}
                checked={selected}
                onChange={() => onChange(theme.key)}
              />
              <span className={styles.themeSwatches} aria-hidden="true">
                <span className={styles.swatch} style={{ background: theme.paper }} />
                <span className={styles.swatch} style={{ background: theme.ink }} />
                <span className={styles.swatch} style={{ background: theme.accent }} />
                <span className={styles.swatch} style={{ background: theme.rule }} />
              </span>
              <span className={styles.themeName}>{theme.name}</span>
              <span className={styles.themeDescription}>{theme.description}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
