import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';

/**
 * Smooth ease-out-expo numeric count-up triggered on mount or viewport entry.
 * Uses requestAnimationFrame directly and respects prefers-reduced-motion.
 */
export function CountUp({
  value,
  decimals = 1,
  prefix = '',
  suffix = '',
  duration = 820,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const elRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    let started = false;

    function run() {
      if (started) return;
      started = true;
      const start = performance.now();
      const from = value * 0.28;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        // easeOutExpo
        const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        setDisplay(from + (value - from) * eased);
        if (t < 1) rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    }

    const node = elRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      run();
      return () => cancelAnimationFrame(rafId);
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          run();
          io.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    io.observe(node);

    return () => {
      io.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [value, duration]);

  return (
    <span ref={elRef} className="num">
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/**
 * Subtle ±3.5px magnetic pointer pull + hover specular sheen on primary CTA buttons.
 * Zero React re-renders on mouse move; automatically disabled on touch devices.
 */
export function MagneticButton({
  className = '',
  children,
  strength = 3.5,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  strength?: number;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function onMove(e: React.MouseEvent<HTMLButtonElement>) {
    if (rafRef.current || !btnRef.current) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const cx = e.clientX;
    const cy = e.clientY;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = btnRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = ((cx - r.left) / r.width - 0.5) * 2 * strength;
      const dy = ((cy - r.top) / r.height - 0.5) * 2 * strength;
      el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    });
  }

  function onLeave() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (btnRef.current) {
      btnRef.current.style.transform = '';
    }
  }

  return (
    <button
      ref={btnRef}
      className={`magnetic-btn ${className}`.trim()}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      {...rest}
    >
      <span className="magnetic-sheen" aria-hidden="true" />
      <span className="magnetic-inner">{children}</span>
    </button>
  );
}

export interface ToastNotice {
  id: number;
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function GlassToast({
  notice,
  onDismiss,
}: {
  notice: ToastNotice | null;
  onDismiss: () => void;
}) {
  if (!notice) return null;

  return (
    <div key={notice.id} className="glass-toast" role="status" aria-live="polite">
      <span className="glass-toast-icon">
        <CheckCircle2 size={16} />
      </span>
      <div className="glass-toast-body">
        <strong>{notice.title}</strong>
        {notice.detail && <small>{notice.detail}</small>}
      </div>
      {notice.actionLabel && notice.onAction && (
        <button
          type="button"
          className="glass-toast-action"
          onClick={() => {
            notice.onAction?.();
            onDismiss();
          }}
        >
          {notice.actionLabel} <ArrowRight size={12} />
        </button>
      )}
      <button
        type="button"
        className="glass-toast-close"
        onClick={onDismiss}
        aria-label="关闭提醒"
      >
        <X size={13} />
      </button>
    </div>
  );
}
