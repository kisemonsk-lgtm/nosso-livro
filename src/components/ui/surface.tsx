import type { HTMLAttributes, ReactNode } from 'react';
import styles from './ui.module.css';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'default' | 'accent' | 'quiet';
  padding?: 'sm' | 'md' | 'lg';
}

const CARD_TONE = {
  default: styles.cardDefault,
  accent: styles.cardAccent,
  quiet: styles.cardQuiet,
} as const;

const CARD_PADDING = {
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
} as const;

export function Card({
  tone = 'default',
  padding = 'md',
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <div
      {...rest}
      className={[styles.card, CARD_TONE[tone], CARD_PADDING[padding], className]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  );
}

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const BADGE_TONE = {
  neutral: styles.badgeNeutral,
  accent: styles.badgeAccent,
  success: styles.badgeSuccess,
  warning: styles.badgeWarning,
  danger: styles.badgeDanger,
} as const;

export function Badge({ tone = 'neutral', className, children, ...rest }: BadgeProps) {
  return (
    <span
      {...rest}
      className={[styles.badge, BADGE_TONE[tone], className].filter(Boolean).join(' ')}
    >
      {children}
    </span>
  );
}

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const ALERT_TONE = {
  info: styles.alertInfo,
  success: styles.alertSuccess,
  warning: styles.alertWarning,
  danger: styles.alertDanger,
} as const;

export function Alert({ tone = 'info', title, children, className }: AlertProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={[styles.alert, ALERT_TONE[tone], className].filter(Boolean).join(' ')}
    >
      {title ? <strong className={styles.alertTitle}>{title}</strong> : null}
      <div>{children}</div>
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={[styles.divider, className].filter(Boolean).join(' ')} />;
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <span className={styles.spinnerWrap} role="status">
      <span className={styles.spinner} aria-hidden="true" />
      <span className={styles.visuallyHidden}>{label}</span>
    </span>
  );
}

export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className={styles.visuallyHidden}>{children}</span>;
}
