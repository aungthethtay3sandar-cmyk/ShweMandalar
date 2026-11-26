import React, { useState } from 'react';

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'vip';
  rippleColor?: string;
}

export const RippleButton: React.FC<RippleButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  rippleColor,
  onClick,
  disabled,
  type = 'button',
  ...rest
}) => {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [wobbling, setWobbling] = useState(false);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = Date.now() + Math.random();

    setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
    setWobbling(true);

    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 550);
    setTimeout(() => {
      setWobbling(false);
    }, 360);

    onClick?.(e);
  };

  const variantClasses: Record<NonNullable<RippleButtonProps['variant']>, string> = {
    primary:
      'bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 shadow-sm shadow-cyan-500/20',
    secondary:
      'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700/90',
    danger:
      'bg-rose-600/90 text-white hover:bg-rose-500 shadow-sm shadow-rose-600/20',
    success:
      'bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 shadow-sm shadow-emerald-500/20',
    ghost:
      'bg-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70',
    vip:
      'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-semibold hover:from-amber-300 hover:to-yellow-200 shadow-sm shadow-amber-500/25',
  };

  const resolvedRipple =
    rippleColor ||
    (variant === 'primary' || variant === 'vip' || variant === 'success'
      ? 'rgba(255, 255, 255, 0.55)'
      : 'rgba(0, 243, 255, 0.35)');

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={`relative overflow-hidden select-none whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
        variantClasses[variant]
      } ${wobbling ? 'animate-water-wobble' : ''} ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full animate-water-ripple"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
            background: `radial-gradient(circle, ${resolvedRipple} 0%, transparent 72%)`,
          }}
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
};
