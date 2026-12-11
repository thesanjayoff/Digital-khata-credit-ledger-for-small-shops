import { useEffect, useId, useRef, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';
import { useApp } from '../state/AppContext';
import { formatINR } from '../lib/money';

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  full,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'whatsapp';
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  loading?: boolean;
  full?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} ${full ? 'btn-full' : ''} ${className}`}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={size === 'sm' ? 18 : 20} /> : null}
      {children ? <span>{children}</span> : null}
    </button>
  );
}

export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon: IconName;
  variant?: 'ghost' | 'soft' | 'danger' | 'primary';
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <button type="button" className={`icon-btn icon-btn-${variant} icon-btn-${size}`} aria-label={label} title={label} {...props}>
      <Icon name={icon} size={size === 'sm' ? 18 : size === 'lg' ? 26 : 22} />
    </button>
  );
}

export function Card({ children, className = '', as: Tag = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'li' } & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`card ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function Section({
  title,
  action,
  children,
  className = ''
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`section ${className}`}>
      <div className="section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Pill({
  children,
  tone = 'neutral',
  icon
}: {
  children: ReactNode;
  tone?: 'neutral' | 'warn' | 'danger' | 'ok' | 'info' | 'demo';
  icon?: IconName;
}) {
  return (
    <span className={`pill pill-${tone}`}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 42, tone }: { name: string; size?: number; tone?: 'green' | 'amber' | 'blue' }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();
  const palette = ['green', 'amber', 'blue', 'rose', 'teal'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash + name.charCodeAt(i)) % palette.length;
  return (
    <span className={`avatar avatar-${tone ?? palette[hash]}`} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {initials || '?'}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  optional
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
  optional?: boolean;
}) {
  return (
    <div className={`field ${error ? 'field-error' : ''}`}>
      <label htmlFor={htmlFor} className="field-label">
        {label}
        {optional ? <span className="muted small"> · {optional ? 'optional' : ''}</span> : null}
      </label>
      {children}
      {error ? <p className="field-msg error">{error}</p> : hint ? <p className="field-msg">{hint}</p> : null}
    </div>
  );
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`input ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`input textarea ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`input select ${className}`} {...props}>
      {children}
    </select>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  autoFocus
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const { t } = useApp();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  return (
    <div className="search-field">
      <Icon name="search" size={20} />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t('search')}
        aria-label={placeholder ?? t('search')}
      />
      {value ? (
        <button type="button" className="search-clear" onClick={() => onChange('')} aria-label={t('clear')}>
          <Icon name="close" size={16} />
        </button>
      ) : null}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className={`switch-row ${disabled ? 'switch-disabled' : ''}`}>
      <div>
        <label htmlFor={id} className="switch-label">
          {label}
        </label>
        {hint ? <p className="field-msg">{hint}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`switch ${checked ? 'switch-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md'
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`sheet sheet-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <IconButton label="Close" icon="close" onClick={onClose} />
        </header>
        <div className="sheet-body">{children}</div>
        {footer ? <footer className="sheet-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  tone = 'danger',
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useApp();
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel ?? t('confirm')}
          </Button>
        </>
      }
    >
      <p className="body-text">{message}</p>
    </Sheet>
  );
}

export function EmptyState({
  icon = 'book',
  title,
  body,
  action
}: {
  icon?: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={30} />
      </span>
      <h3>{title}</h3>
      {body ? <p>{body}</p> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          className={`tab ${value === tab.value ? 'tab-active' : ''}`}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined ? <span className="tab-count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={`segment ${value === option.value ? 'segment-active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.icon ? <Icon name={option.icon} size={17} /> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Money({ paise, className = '', sign }: { paise: number; className?: string; sign?: boolean }) {
  const { masked } = useApp();
  if (masked) return <span className={`money ${className}`}>₹ ••••</span>;
  const prefix = sign && paise > 0 ? '+' : '';
  return <span className={`money ${className}`}>{prefix}{formatINR(paise)}</span>;
}

export function Bars({ items }: { items: { label: string; value: number; tone?: 'green' | 'amber' | 'red' }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bars">
      {items.map((item) => (
        <div key={item.label} className="bar-row">
          <span className="bar-label">{item.label}</span>
          <span className="bar-track">
            <span className={`bar-fill bar-${item.tone ?? 'green'}`} style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} />
          </span>
          <Money paise={item.value} className="bar-value" />
        </div>
      ))}
    </div>
  );
}

export function ToastHost() {
  const { view } = useApp();
  if (!view.toasts.length) return null;
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {view.toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`}>
          <Icon name={toast.tone === 'error' ? 'alert' : toast.tone === 'warn' ? 'alert' : 'check'} size={18} />
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

export function UndoBar() {
  const { undo, performUndo, dismissUndo, t } = useApp();
  if (!undo) return null;
  return (
    <div className="undo-bar" role="status">
      <span>{undo.label}</span>
      <div className="undo-actions">
        <button type="button" onClick={() => void performUndo()} className="undo-btn">
          <Icon name="undo" size={17} /> {t('undo')}
        </button>
        <button type="button" onClick={dismissUndo} className="undo-close" aria-label={t('close')}>
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}

export function OfflineBanner() {
  const { view, t } = useApp();
  if (view.online) return null;
  return (
    <div className="offline-banner">
      <Icon name="wifiOff" size={16} />
      <span>{t('toast_offline')}</span>
    </div>
  );
}
