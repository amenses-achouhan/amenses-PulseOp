'use client';

import type { InputHTMLAttributes, ButtonHTMLAttributes } from 'react';

// ─── Loading Spinner ───────────────────────────────────────────────
export function LoadingSpinner({ size = 20 }: { size?: number }) {
  return (
    <span
      className="spinner"
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        border: '2px solid var(--color-border, #ccc)',
        borderTopColor: 'var(--color-primary, #0070f3)',
        borderRadius: '50%',
        animation: 'spin 0.6s linear infinite',
      }}
      aria-label="Loading"
    />
  );
}

// ─── Error Alert ────────────────────────────────────────────────────
export function ErrorAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      style={{
        padding: '0.75rem 1rem',
        borderRadius: 6,
        background: '#fef2f2',
        color: '#b91c1c',
        border: '1px solid #fecaca',
        fontSize: '0.875rem',
      }}
    >
      {message}
    </div>
  );
}

// ─── Form Field Wrapper ─────────────────────────────────────────────
type FormFieldProps = {
  label: string;
  error?: string;
  children: React.ReactNode;
};

export function FormField({ label, error, children }: FormFieldProps) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{label}</span>
      {children}
      {error && (
        <span style={{ fontSize: '0.75rem', color: '#b91c1c' }}>{error}</span>
      )}
    </label>
  );
}

// ─── Text Input ─────────────────────────────────────────────────────
type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  error?: string;
};

export function Input({ error, ...props }: InputProps) {
  return (
    <input
      {...props}
      style={{
        padding: '0.5rem 0.75rem',
        borderRadius: 6,
        border: `1px solid ${error ? '#fecaca' : 'var(--color-border, #d1d5db)'}`,
        fontSize: '0.875rem',
        outline: 'none',
        ...(props.style ?? {}),
      }}
    />
  );
}

// ─── Select Input ───────────────────────────────────────────────────
type SelectProps = {
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  options: { value: string; label: string }[];
  error?: string;
  name?: string;
  defaultValue?: string;
  required?: boolean;
};

export function Select({ label, value, onChange, options, error, name, defaultValue, required }: SelectProps) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{label}</span>
      <select
        name={name}
        defaultValue={defaultValue}
        required={required}
        value={value !== undefined ? value : undefined}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        style={{
          padding: '0.5rem 0.75rem',
          borderRadius: 6,
          border: `1px solid ${error ? '#fecaca' : 'var(--color-border, #d1d5db)'}`,
          fontSize: '0.875rem',
          outline: 'none',
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <span style={{ fontSize: '0.75rem', color: '#b91c1c' }}>{error}</span>
      )}
    </label>
  );
}

// ─── Button ─────────────────────────────────────────────────────────
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
};

export function Button({
  children,
  loading,
  disabled,
  variant = 'primary',
  style,
  ...props
}: ButtonProps) {
  const variantStyles: Record<string, React.CSSProperties> = {
    primary: {
      background: '#0070f3',
      color: '#fff',
      border: 'none',
    },
    secondary: {
      background: 'transparent',
      color: '#374151',
      border: '1px solid #d1d5db',
    },
    danger: {
      background: '#dc2626',
      color: '#fff',
      border: 'none',
    },
  };

  return (
    <button
      {...props}
      disabled={disabled || loading}
      style={{
        padding: '0.5rem 1rem',
        borderRadius: 6,
        fontSize: '0.875rem',
        fontWeight: 500,
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled || loading ? 0.6 : 1,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        ...variantStyles[variant],
        ...style,
      }}
    >
      {loading && <LoadingSpinner size={14} />}
      {children}
    </button>
  );
}
