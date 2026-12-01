import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { back } from '../lib/router.js';
import { parseNum } from '../lib/util.js';

export function Header({ title, sub, onBack, backTo, right, big }) {
  const showBack = onBack || backTo !== undefined;
  return (
    <header class={'hdr' + (big ? ' hdr-big' : '')}>
      {showBack && (
        <button class="icon-btn" aria-label="Zurück" onClick={() => (onBack ? onBack() : back(backTo || '/'))}>
          <Icon name="back" />
        </button>
      )}
      <div class="hdr-title">
        <h1>{title}</h1>
        {sub && <div class="hdr-sub">{sub}</div>}
      </div>
      <div class="hdr-right">{right}</div>
    </header>
  );
}

export const Card = ({ children, class: c = '', onClick, title, action }) => (
  <section class={'card ' + c + (onClick ? ' tappable' : '')} onClick={onClick}>
    {(title || action) && (
      <div class="card-hd">
        {title && <h2>{title}</h2>}
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Btn = ({ children, kind = 'primary', icon, onClick, disabled, class: c = '', type = 'button', small, block }) => (
  <button
    type={type}
    class={`btn btn-${kind}${small ? ' btn-sm' : ''}${block ? ' btn-block' : ''} ${c}`}
    onClick={onClick}
    disabled={disabled}
  >
    {icon && <Icon name={icon} size={small ? 18 : 20} />}
    {children && <span>{children}</span>}
  </button>
);

export const IconBtn = ({ name, onClick, label, class: c = '', size }) => (
  <button class={'icon-btn ' + c} aria-label={label} title={label} onClick={onClick}>
    <Icon name={name} size={size} />
  </button>
);

export function Field({ label, hint, children }) {
  return (
    <label class="field">
      {label && <span class="field-label">{label}</span>}
      {children}
      {hint && <span class="field-hint">{hint}</span>}
    </label>
  );
}

export function TextInput({ value, onInput, placeholder, autofocus, type = 'text', ...rest }) {
  const r = useRef();
  useEffect(() => {
    if (autofocus && r.current) setTimeout(() => r.current && r.current.focus(), 50);
  }, []);
  return (
    <input
      ref={r}
      class="input"
      type={type}
      value={value ?? ''}
      placeholder={placeholder}
      onInput={(e) => onInput(e.currentTarget.value)}
      {...rest}
    />
  );
}

/** Zahleneingabe mit Komma-Unterstützung. value: number|'' ; onChange(number|NaN) */
export function NumInput({ value, onChange, placeholder, suffix, decimals = true, autofocus, class: c = '', ...rest }) {
  const [txt, setTxt] = useState(value === undefined || value === null || Number.isNaN(value) ? '' : String(value).replace('.', ','));
  const r = useRef();
  useEffect(() => {
    const cur = parseNum(txt);
    if (value !== undefined && value !== null && !Number.isNaN(value) && cur !== value) setTxt(String(value).replace('.', ','));
    if ((value === undefined || value === null || (typeof value === 'number' && Number.isNaN(value))) && txt !== '' && !Number.isNaN(cur)) setTxt('');
  }, [value]);
  useEffect(() => {
    if (autofocus && r.current) setTimeout(() => r.current && r.current.focus(), 60);
  }, []);
  return (
    <div class={'num-wrap ' + c}>
      <input
        ref={r}
        class="input num"
        type="text"
        inputMode={decimals ? 'decimal' : 'numeric'}
        value={txt}
        placeholder={placeholder}
        onFocus={(e) => e.currentTarget.select()}
        onInput={(e) => {
          const v = e.currentTarget.value.replace(/[^0-9.,:-]/g, '');
          setTxt(v);
          onChange(parseNum(v));
        }}
        {...rest}
      />
      {suffix && <span class="num-suffix">{suffix}</span>}
    </div>
  );
}

export function Seg({ options, value, onChange, class: c = '' }) {
  return (
    <div class={'seg ' + c} role="tablist">
      {options.map((o) => (
        <button
          role="tab"
          aria-selected={o.value === value}
          class={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Choice({ options, value, onChange }) {
  return (
    <div class="choices">
      {options.map((o) => (
        <button class={'choice' + (o.value === value ? ' on' : '')} onClick={() => onChange(o.value)}>
          <span class="choice-label">{o.label}</span>
          {o.sub && <span class="choice-sub">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

export function Sheet({ open, onClose, title, children, full }) {
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('noscroll');
    return () => document.body.classList.remove('noscroll');
  }, [open]);
  if (!open) return null;
  return (
    <div class="sheet-bg" onClick={onClose}>
      <div class={'sheet' + (full ? ' sheet-full' : '')} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div class="sheet-hd">
          <h2>{title}</h2>
          <IconBtn name="close" label="Schließen" onClick={onClose} />
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Bar({ value, max, color, height = 8 }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const over = max > 0 && value > max * 1.02;
  return (
    <div class="bar" style={{ height: height + 'px' }}>
      <div class={'bar-fill' + (over ? ' over' : '')} style={{ width: pct * 100 + '%', background: over ? undefined : color }} />
    </div>
  );
}

export function Ring({ value, max, size = 120, stroke = 11, children, color = 'var(--accent)' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const over = max > 0 && value > max * 1.02;
  return (
    <div class="ring" style={{ width: size + 'px', height: size + 'px' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" stroke-width={stroke} />
        {pct > 0 && <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? 'var(--danger)' : color}
          stroke-width={stroke}
          stroke-linecap="round"
          stroke-dasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .4s ease' }}
        />}
      </svg>
      <div class="ring-in">{children}</div>
    </div>
  );
}

export const Empty = ({ icon = 'info', title, text, children }) => (
  <div class="empty">
    <Icon name={icon} size={30} />
    {title && <strong>{title}</strong>}
    {text && <p>{text}</p>}
    {children}
  </div>
);

export const Row = ({ children, onClick, class: c = '' }) => (
  <div class={'row ' + c + (onClick ? ' tappable' : '')} onClick={onClick}>
    {children}
  </div>
);

export const Stat = ({ label, value, unit, sub }) => (
  <div class="stat">
    <div class="stat-label">{label}</div>
    <div class="stat-value">
      {value}
      {unit && <span class="stat-unit"> {unit}</span>}
    </div>
    {sub && <div class="stat-sub">{sub}</div>}
  </div>
);

/* ---------- globale Dialoge & Toasts ---------- */
export function confirmDialog(text, { ok = 'OK', danger = false } = {}) {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('df-confirm', { detail: { text, ok, danger, resolve } }));
  });
}
export function toast(text) {
  window.dispatchEvent(new CustomEvent('df-toast', { detail: text }));
}

export function GlobalLayer() {
  const [conf, setConf] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    const c = (e) => setConf(e.detail);
    let t;
    const m = (e) => {
      setMsg(e.detail);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener('df-confirm', c);
    window.addEventListener('df-toast', m);
    return () => {
      window.removeEventListener('df-confirm', c);
      window.removeEventListener('df-toast', m);
    };
  }, []);
  const close = (v) => {
    conf.resolve(v);
    setConf(null);
  };
  return (
    <>
      {conf && (
        <div class="sheet-bg center" onClick={() => close(false)}>
          <div class="dialog" onClick={(e) => e.stopPropagation()} role="alertdialog">
            <p>{conf.text}</p>
            <div class="dialog-btns">
              <Btn kind="ghost" onClick={() => close(false)}>
                Abbrechen
              </Btn>
              <Btn kind={conf.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
                {conf.ok}
              </Btn>
            </div>
          </div>
        </div>
      )}
      {msg && <div class="toast">{msg}</div>}
    </>
  );
}
