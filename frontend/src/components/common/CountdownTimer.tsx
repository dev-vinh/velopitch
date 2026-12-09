import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatCountdown } from '../../lib/format';

interface CountdownTimerProps {
  targetAt: string;
  serverTime?: string;
  prefix?: string;
  suffix?: string;
  expiredLabel?: string;
  variant?: 'warning' | 'danger' | 'subtle';
  showIcon?: boolean;
  className?: string;
  onExpire?: () => void;
}

export function CountdownTimer({
  targetAt,
  serverTime,
  prefix,
  suffix,
  expiredLabel = 'Đã hết thời gian',
  variant = 'warning',
  showIcon = true,
  className = '',
  onExpire,
}: CountdownTimerProps) {
  const offsetMs = useMemo(() => {
    if (!serverTime) return 0;
    return new Date(serverTime).getTime() - Date.now();
  }, [serverTime]);

  const computeRemaining = () => {
    const nowAdjusted = Date.now() + offsetMs;
    return Math.max(0, new Date(targetAt).getTime() - nowAdjusted);
  };

  const [remainingMs, setRemainingMs] = useState<number>(computeRemaining);
  const expiredFiredRef = useRef(false);

  useEffect(() => {
    expiredFiredRef.current = false;
    setRemainingMs(computeRemaining());
    const id = window.setInterval(() => {
      const next = computeRemaining();
      setRemainingMs(next);
      if (next <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        onExpire?.();
      }
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetAt, offsetMs]);

  const isExpired = remainingMs <= 0;

  const variantClasses: Record<typeof variant, string> = {
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
    subtle: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold tabular-nums ${variantClasses[variant]} ${className}`}
    >
      {showIcon && <Clock className="w-3.5 h-3.5 shrink-0" />}
      {isExpired ? (
        <span>{expiredLabel}</span>
      ) : (
        <span>
          {prefix ? `${prefix} ` : ''}
          <strong className="font-bold">{formatCountdown(remainingMs)}</strong>
          {suffix ? ` ${suffix}` : ''}
        </span>
      )}
    </span>
  );
}
