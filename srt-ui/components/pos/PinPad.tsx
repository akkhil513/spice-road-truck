'use client';
import { useCallback, useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { PosError } from '@/lib/pos';

interface PinPadProps {
  title: string;
  subtitle?: string;
  /** Called with the 6 digits; throw (PosError) to show an error. */
  onSubmit: (pin: string) => Promise<void>;
  /** Called on every key press, e.g. to unlock sound. */
  onTap?: () => void;
}

const LENGTH = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const keyClass =
  'flex h-20 items-center justify-center rounded-card bg-cream/10 font-display text-3xl text-cream transition-colors duration-150 ease-[var(--ease-out)] hover:bg-cream/20 active:bg-cream/30 disabled:opacity-40';

export default function PinPad({ title, subtitle, onSubmit, onTap }: PinPadProps) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const waitSeconds = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const blocked = busy || waitSeconds > 0;

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  // Submits as soon as the sixth digit is in.
  useEffect(() => {
    if (pin.length !== LENGTH) return;
    let cancelled = false;
    setBusy(true);
    setError('');
    onSubmit(pin)
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof PosError && e.status === 429) {
          setLockedUntil(Date.now() + (e.retryAfter ?? 300) * 1000);
          setNow(Date.now());
          setError('Too many wrong PINs');
        } else {
          setError(e instanceof PosError ? e.message : 'Could not sign in, try again');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBusy(false);
          setPin('');
        }
      });
    return () => {
      cancelled = true;
    };
    // onSubmit is intentionally not a dependency: only a completed PIN should trigger a sign-in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  const press = useCallback((digit: string) => {
    onTap?.();
    if (blocked) return;
    setError('');
    setPin((prev) => (prev.length < LENGTH ? prev + digit : prev));
  }, [blocked, onTap]);

  const back = useCallback(() => {
    onTap?.();
    if (blocked) return;
    setPin((prev) => prev.slice(0, -1));
  }, [blocked, onTap]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, back]);

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-char px-6 py-10 text-cream">
      <h1 className="font-display text-4xl tracking-[-0.02em]">{title}</h1>
      {subtitle && <p className="mt-2 text-base text-cream/70">{subtitle}</p>}

      <div className="mt-10 flex gap-4" role="img" aria-label={`${pin.length} of ${LENGTH} digits entered`}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            className={`h-4 w-4 rounded-full border-2 transition-colors duration-150 ease-[var(--ease-out)] ${
              i < pin.length ? 'border-saffron bg-saffron' : 'border-cream/40'
            }`}
          />
        ))}
      </div>

      <p role="alert" className="mt-5 h-6 text-[15px] text-saffron">
        {waitSeconds > 0
          ? `${error}. Try again in ${Math.floor(waitSeconds / 60)}:${String(waitSeconds % 60).padStart(2, '0')}`
          : error}
      </p>

      <div className="mt-6 grid w-full max-w-xs grid-cols-3 gap-3">
        {KEYS.map((digit) => (
          <button key={digit} type="button" onClick={() => press(digit)} disabled={blocked} className={keyClass}>
            {digit}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} disabled={blocked} className={keyClass}>0</button>
        <button type="button" onClick={back} disabled={blocked} aria-label="Delete last digit" className={keyClass}>
          <Delete size={28} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
