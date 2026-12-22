import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import { T } from '../constants';

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

interface BtnProps {
  children?: ReactNode;
  variant?: BtnVariant;
  onClick?: () => void;
  disabled?: boolean;
  small?: boolean;
  icon?: ReactNode;
  full?: boolean;
  style?: CSSProperties;
}

export function Btn({ children, variant = 'primary', onClick, disabled, small, icon, full, style: s }: BtnProps) {
  const variants: Record<BtnVariant, { bg: string; color: string; border: string }> = {
    primary:   { bg: T.amber,    color: '#000',    border: T.amber },
    secondary: { bg: T.border,   color: T.muted,   border: T.border },
    ghost:     { bg: 'transparent', color: T.muted, border: 'transparent' },
    danger:    { bg: T.redDim,   color: T.red,     border: `color-mix(in srgb, ${T.red} 40%, transparent)` },
    success:   { bg: T.greenDim, color: T.green,   border: `color-mix(in srgb, ${T.green} 40%, transparent)` },
  };
  const v = variants[variant];
  return (
    <button onClick={onClick} disabled={disabled} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, justifyContent: 'center', padding: small ? '6px 14px' : '10px 20px', background: v.bg, color: v.color, border: `1px solid ${v.border}`, borderRadius: 8, cursor: disabled ? 'not-allowed' : 'pointer', fontSize: small ? 11 : 13, fontWeight: 600, fontFamily: T.font, opacity: disabled ? .5 : 1, transition: 'background-color .15s, border-color .15s, color .15s, opacity .15s', width: full ? '100%' : undefined, letterSpacing: '.03em', ...s }}>
      {icon && <span style={{ display: 'flex' }}>{icon}</span>}
      {children}
    </button>
  );
}

interface InputProps {
  label?: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  hint?: string;
  mono?: boolean;
  disabled?: boolean;
}

export function Input({ label, value, onChange, placeholder, type = 'text', hint, mono = true, disabled }: InputProps) {
  const [show, setShow] = useState(false);
  const isPass = type === 'password';
  return (
    <div style={{ marginBottom: 16 }}>
      {label && <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginBottom: 6, letterSpacing: '.08em' }}>{label}</div>}
      <div style={{ position: 'relative' }}>
        <input type={isPass && !show ? 'password' : 'text'} value={value || ''} onChange={e => onChange(e.target.value)} placeholder={placeholder} disabled={disabled}
          style={{ width: '100%', background: T.bg, border: `1px solid ${T.border}`, borderRadius: 8, padding: isPass ? '9px 38px 9px 12px' : '9px 12px', color: T.text, fontSize: 12, fontFamily: mono ? T.font : T.sans, outline: 'none', transition: 'border .15s', opacity: disabled ? .6 : 1, boxSizing: 'border-box' }}
          onFocus={e => { if (!disabled) e.target.style.borderColor = T.amber; }}
          onBlur={e => { e.target.style.borderColor = T.border; }} />
        {isPass && <button onClick={() => setShow(s => !s)} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: T.muted }}>{show ? <EyeOff size={14} /> : <Eye size={14} />}</button>}
      </div>
      {hint && <div style={{ color: T.muted, fontSize: 10, marginTop: 5, fontFamily: T.sans }}>{hint}</div>}
    </div>
  );
}

type SelectOption = string | number | { value: string | number; label?: string };

interface SelectProps {
  label?: string;
  value?: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  hint?: string;
}

export function Select({ label, value, onChange, options, hint }: SelectProps) {
  return (
    <div style={{ marginBottom: 16 }}>
      {label && <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginBottom: 6, letterSpacing: '.08em' }}>{label}</div>}
      <select value={value || ''} onChange={e => onChange(e.target.value)} style={{ width: '100%', background: T.bg, border: `1px solid ${T.border}`, borderRadius: 8, padding: '9px 12px', color: T.text, fontSize: 12, fontFamily: T.font, outline: 'none', cursor: 'pointer', boxSizing: 'border-box' }}>
        {options.map(o => {
          const v = String(typeof o === 'object' ? (o.value ?? '') : o);
          const l = typeof o === 'object' ? (o.label ?? v) : String(o);
          return <option key={v} value={v}>{l}</option>;
        })}
      </select>
      {hint && <div style={{ color: T.muted, fontSize: 10, marginTop: 5, fontFamily: T.sans }}>{hint}</div>}
    </div>
  );
}

interface CardProps {
  children?: ReactNode;
  title?: string;
  sub?: string;
  accent?: string;
  style?: CSSProperties;
  noPad?: boolean;
}

export function Card({ children, title, sub, accent, style: s, noPad }: CardProps) {
  return (
    <div style={{ background: T.card, border: `1px solid ${accent ? `color-mix(in srgb, ${accent} 40%, transparent)` : T.border}`, borderRadius: 14, padding: noPad ? 0 : 20, overflow: 'hidden', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-blur)', boxShadow: 'var(--glass-shadow)', ...s }}>
      {(title || sub) && <div style={{ marginBottom: 16, padding: noPad ? '20px 20px 0' : 0 }}>{title && <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, letterSpacing: '.1em' }}>{title}</div>}{sub && <div style={{ color: T.text, fontSize: 14, fontWeight: 600, fontFamily: T.sans, marginTop: 4 }}>{sub}</div>}</div>}
      {children}
    </div>
  );
}

interface BadgeProps {
  children?: ReactNode;
  color: string;
}

export function Badge({ children, color }: BadgeProps) {
  return <span style={{ background: `color-mix(in srgb, ${color} 20%, transparent)`, color, border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`, borderRadius: 20, padding: '2px 10px', fontSize: 10, fontFamily: T.font, fontWeight: 600 }}>{children}</span>;
}

interface ModalProps {
  title?: string;
  sub?: string;
  onClose: () => void;
  children?: ReactNode;
  wide?: boolean;
}

export function Modal({ title, sub, onClose, children, wide }: ModalProps) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000000d0', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16, backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}>
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, padding: 28, width: '100%', maxWidth: wide ? 700 : 460, maxHeight: '88vh', overflowY: 'auto', animation: 'fadeIn .2s ease', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-blur)', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div><div style={{ color: T.text, fontSize: 17, fontWeight: 700, fontFamily: T.sans }}>{title}</div>{sub && <div style={{ color: T.muted, fontSize: 12, marginTop: 4, fontFamily: T.sans }}>{sub}</div>}</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.muted, padding: 4 }}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface StatProps {
  label: string;
  value: string | number;
  color?: string;
  size?: number;
}

export function Stat({ label, value, color, size = 22 }: StatProps) {
  return (
    <div>
      <div style={{ color: T.muted, fontSize: 10, fontFamily: T.font, marginBottom: 3 }}>{label}</div>
      <div style={{ color, fontSize: size, fontWeight: 700, fontFamily: T.font, letterSpacing: '-0.5px' }}>{value}</div>
    </div>
  );
}

interface SpinnerProps {
  size?: number;
  color?: string;
}

export function Spinner({ size = 20, color }: SpinnerProps) {
  return <div style={{ width: size, height: size, border: `2px solid ${T.border}`, borderTop: `2px solid ${color || T.amber}`, borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />;
}

interface StatusDotProps {
  online?: boolean;
}

export function StatusDot({ online }: StatusDotProps) {
  return <div style={{ width: 6, height: 6, borderRadius: '50%', background: online ? T.green : T.red, boxShadow: online ? `0 0 6px ${T.green}` : undefined, flexShrink: 0 }} />;
}
