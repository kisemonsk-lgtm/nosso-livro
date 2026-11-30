import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './ui.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASS = {
  primary: styles.primary,
  secondary: styles.secondary,
  ghost: styles.ghost,
  danger: styles.dangerButton,
} as const;

interface ButtonStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
}

export function buttonClassName(options: ButtonStyleProps = {}): string {
  const variant = VARIANT_CLASS[options.variant ?? 'primary'];
  return [styles.button, variant, styles[options.size ?? 'md'], options.block ? styles.block : '']
    .filter(Boolean)
    .join(' ');
}

function ButtonContent({ loading, children }: { loading?: boolean; children: ReactNode }) {
  if (!loading) return <>{children}</>;
  return (
    <>
      <span className={styles.spinner} aria-hidden="true" />
      <span className={styles.visuallyHidden}>Carregando…</span>
      <span aria-hidden="true">{children}</span>
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleProps {}

export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  loading = false,
  className,
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[buttonClassName({ variant, size, block }), className].filter(Boolean).join(' ')}
    >
      <ButtonContent loading={loading}>{children}</ButtonContent>
    </button>
  );
}

export interface ButtonLinkProps
  extends AnchorHTMLAttributes<HTMLAnchorElement>, ButtonStyleProps {}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  block = false,
  loading = false,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <a
      {...rest}
      aria-busy={loading || undefined}
      className={[buttonClassName({ variant, size, block }), className].filter(Boolean).join(' ')}
    >
      <ButtonContent loading={loading}>{children}</ButtonContent>
    </a>
  );
}
