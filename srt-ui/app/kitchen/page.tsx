'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Lock, Volume2, VolumeX, WifiOff } from 'lucide-react';
import PinPad from '@/components/pos/PinPad';
import { createChime } from '@/lib/chime';
import {
  getCompletedTickets, getOpenTickets, setItemStatus, ItemStatus, KitchenItem, KitchenTicket,
} from '@/lib/kitchenApi';
import { loadSession, PinSession, pinLogin, pinLogout, PosError } from '@/lib/pos';

type Tab = 'active' | 'ready' | 'history';

const POLL_OPEN_MS = 4000;
const POLL_HISTORY_MS = 15000;
const LONG_PRESS_MS = 600;
const WARN_MINUTES = 10;
const LATE_MINUTES = 20;
const SOUND_KEY = 'srt-kitchen-sound';

const SOURCE_LABELS: Record<string, string> = {
  ONLINE: 'Online', COUNTER: 'Counter', KIOSK: 'Kiosk', UBER_EATS: 'Uber Eats', DOORDASH: 'DoorDash',
};

const NEXT: Partial<Record<ItemStatus, ItemStatus>> = { PENDING: 'TICKED', TICKED: 'CLEARED' };
const BACK: Partial<Record<ItemStatus, ItemStatus>> = { TICKED: 'PENDING', CLEARED: 'TICKED' };

function label(source: string): string {
  return SOURCE_LABELS[source] ?? source.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
}

function minutesSince(iso: string | null, now: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 60000));
}

const tabClass = (active: boolean) =>
  `inline-flex h-11 items-center gap-2 rounded-control px-4 text-[15px] font-medium transition-colors duration-150 ease-[var(--ease-out)] ${
    active ? 'bg-cream text-ink' : 'text-cream/80 hover:bg-cream/10'
  }`;

export default function KitchenPage() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<PinSession | null>(null);
  const [tab, setTab] = useState<Tab>('active');
  const [open, setOpen] = useState<KitchenTicket[]>([]);
  const [history, setHistory] = useState<KitchenTicket[]>([]);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');
  const [soundOn, setSoundOn] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  const chime = useRef(createChime());
  const knownOrders = useRef<Set<string> | null>(null);
  const tokenRef = useRef<string | null>(null);
  // Sound flag for the polling callback without restarting the timer.
  const soundOnRef = useRef(true);

  // The saved session and sound choice are read on the client only.
  useEffect(() => {
    setSession(loadSession());
    try {
      setSoundOn(localStorage.getItem(SOUND_KEY) !== 'off');
    } catch {
      // Storage blocked: sound stays on.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    tokenRef.current = session?.token ?? null;
  }, [session]);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  const endSession = useCallback(() => {
    setSession(null);
    setOpen([]);
    setHistory([]);
    knownOrders.current = null;
  }, []);

  const handleError = useCallback((e: unknown) => {
    if (e instanceof PosError && e.status === 401) {
      endSession();
      return;
    }
    setOffline(true);
  }, [endSession]);

  const loadOpen = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return;
    try {
      const tickets = await getOpenTickets(token);
      setOpen(tickets);
      setOffline(false);
      const known = knownOrders.current;
      if (known !== null && tickets.some((t) => !known.has(t.sk)) && soundOnRef.current) chime.current.play();
      knownOrders.current = new Set(tickets.map((t) => t.sk));
    } catch (e) {
      handleError(e);
    }
  }, [handleError]);

  const loadHistory = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return;
    try {
      setHistory(await getCompletedTickets(token));
      setOffline(false);
    } catch (e) {
      handleError(e);
    }
  }, [handleError]);

  // Poll the open tickets while signed in and the screen is visible.
  useEffect(() => {
    if (!session) return;
    void loadOpen();
    const timer = setInterval(() => {
      if (!document.hidden) void loadOpen();
    }, POLL_OPEN_MS);
    const onVisible = () => {
      if (!document.hidden) void loadOpen();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [session, loadOpen]);

  useEffect(() => {
    if (!session || tab !== 'history') return;
    void loadHistory();
    const timer = setInterval(() => {
      if (!document.hidden) void loadHistory();
    }, POLL_HISTORY_MS);
    return () => clearInterval(timer);
  }, [session, tab, loadHistory]);

  // Ticket ages and the clock.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Keep the display awake while the kitchen screen is open.
  useEffect(() => {
    if (!session || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        // Not allowed right now (e.g. low battery): the screen may dim.
      }
    };
    void request();
    const onVisible = () => {
      if (!document.hidden) void request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [session]);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    setTimeout(() => setNotice(''), 3500);
  }, []);

  const changeItem = useCallback(async (ticket: KitchenTicket, item: KitchenItem, to: ItemStatus) => {
    const token = tokenRef.current;
    if (!token) return;
    const from = item.itemStatus;
    // Show the change at once; the next load confirms or corrects it.
    setOpen((prev) => prev.map((t) => t.sk !== ticket.sk ? t : {
      ...t, items: t.items.map((i) => i.lineId === item.lineId ? { ...i, itemStatus: to } : i),
    }));
    try {
      await setItemStatus(token, ticket.sk, item.lineId, from, to);
    } catch (e) {
      if (e instanceof PosError && e.status === 409) showNotice('Changed on another screen, refreshed');
      else if (e instanceof PosError && e.status === 403) showNotice('This item belongs to another station');
      else if (!(e instanceof PosError && e.status === 401)) showNotice('Could not save, try again');
      handleError(e);
    }
    void loadOpen();
  }, [handleError, loadOpen, showNotice]);

  const toggleSound = () => {
    chime.current.unlock();
    const next = !soundOn;
    setSoundOn(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
    if (next) chime.current.play();
  };

  const lock = async () => {
    const token = session?.token;
    endSession();
    if (token) await pinLogout(token);
  };

  const active = useMemo(() => open.filter((t) => t.items.some((i) => i.itemStatus !== 'CLEARED')), [open]);
  const readyTickets = useMemo(
    () => open.filter((t) => t.items.length > 0 && t.items.every((i) => i.itemStatus === 'CLEARED')), [open]);

  if (!ready) return <div className="min-h-svh bg-char" />;

  if (!session) {
    return (
      <PinPad
        title="Kitchen"
        subtitle="Enter your PIN"
        onTap={() => chime.current.unlock()}
        onSubmit={async (pin) => {
          const signedIn = await pinLogin(pin);
          knownOrders.current = null;
          setSession(signedIn);
        }}
      />
    );
  }

  const shown = tab === 'active' ? active : tab === 'ready' ? readyTickets : history;
  const clock = new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="min-h-svh bg-char text-cream">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-cream/15 bg-char px-4 py-3">
        <div className="mr-2">
          <p className="font-display text-2xl leading-none tracking-[-0.02em]">{session.stationName ?? 'All stations'}</p>
          <p className="mt-1 text-xs text-cream/60">{session.name}</p>
        </div>
        <nav className="flex gap-1" aria-label="Kitchen views">
          <button type="button" className={tabClass(tab === 'active')} onClick={() => setTab('active')}>
            Active <span className="tabular-nums opacity-70">{active.length}</span>
          </button>
          <button type="button" className={tabClass(tab === 'ready')} onClick={() => setTab('ready')}>
            Ready <span className="tabular-nums opacity-70">{readyTickets.length}</span>
          </button>
          <button type="button" className={tabClass(tab === 'history')} onClick={() => setTab('history')}>
            Completed
          </button>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {offline && (
            <span role="status" className="inline-flex items-center gap-1 rounded-control bg-saffron px-3 py-2 text-sm font-medium text-ink">
              <WifiOff size={16} strokeWidth={1.5} /> Connection lost, retrying
            </span>
          )}
          <span className="px-2 text-lg tabular-nums text-cream/80">{clock}</span>
          <button type="button" onClick={toggleSound} aria-label={soundOn ? 'Mute new order sound' : 'Turn on new order sound'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-cream/80 transition-colors duration-150 ease-[var(--ease-out)] hover:bg-cream/10">
            {soundOn ? <Volume2 size={20} strokeWidth={1.5} /> : <VolumeX size={20} strokeWidth={1.5} />}
          </button>
          <button type="button" onClick={lock}
            className="inline-flex h-11 items-center gap-2 rounded-control border border-cream/30 px-4 text-[15px] font-medium text-cream transition-colors duration-150 ease-[var(--ease-out)] hover:bg-cream/10">
            <Lock size={16} strokeWidth={1.5} /> Lock
          </button>
        </div>
      </header>

      {notice && (
        <p role="status" className="mx-4 mt-3 rounded-control bg-saffron px-4 py-2 text-[15px] font-medium text-ink">{notice}</p>
      )}

      <main className="p-4">
        {shown.length === 0 ? (
          <p className="mt-24 text-center font-display text-3xl text-cream/50">
            {tab === 'active' ? 'No open orders' : tab === 'ready' ? 'Nothing waiting for pickup' : 'No completed orders yet today'}
          </p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] items-start gap-4">
            {shown.map((ticket) => (
              <li key={ticket.sk}>
                <Ticket ticket={ticket} tab={tab} now={now} onChange={changeItem} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

function Ticket({ ticket, tab, now, onChange }: {
  ticket: KitchenTicket;
  tab: Tab;
  now: number;
  onChange: (ticket: KitchenTicket, item: KitchenItem, to: ItemStatus) => void;
}) {
  const age = minutesSince(ticket.sentToKitchenAt, now);
  const ageClass = age === null || tab === 'history' ? 'text-ink-2'
    : age >= LATE_MINUTES ? 'font-medium text-negative'
    : age >= WARN_MINUTES ? 'font-medium text-accent' : 'text-ink-2';
  const items = tab === 'active' ? ticket.items.filter((i) => i.itemStatus !== 'CLEARED') : ticket.items;
  const place = ticket.orderType === 'DINE_IN' ? (ticket.tableNumber ? `Dine-in, table ${ticket.tableNumber}` : 'Dine-in') : 'To go';

  return (
    <article className="overflow-hidden rounded-card bg-cream text-ink">
      <div className="flex items-start justify-between gap-3 border-b border-dashed border-ink/25 p-4">
        <div className="min-w-0">
          <p className="font-display text-3xl leading-none tracking-[-0.02em]">{ticket.orderNumber}</p>
          <p className="mt-2 truncate text-[15px]">{ticket.customerName || 'Guest'}</p>
          <p className="mt-1 text-sm text-ink-2">{label(ticket.source)} · {place}</p>
        </div>
        {age !== null && <p className={`shrink-0 text-xl tabular-nums ${ageClass}`}>{age} min</p>}
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.lineId} className="border-b border-line last:border-b-0">
            <ItemRow
              item={item}
              tab={tab}
              onAdvance={() => { const to = NEXT[item.itemStatus]; if (to) onChange(ticket, item, to); }}
              onRecall={() => { const to = BACK[item.itemStatus]; if (to) onChange(ticket, item, to); }}
            />
          </li>
        ))}
      </ul>
    </article>
  );
}

function ItemRow({ item, tab, onAdvance, onRecall }: {
  item: KitchenItem;
  tab: Tab;
  onAdvance: () => void;
  onRecall: () => void;
}) {
  const timer = useRef<number | null>(null);
  const longPressed = useRef(false);

  const stop = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const done = item.itemStatus !== 'PENDING';
  const readOnly = tab === 'history';

  // Active: tap moves forward, long press takes one step back. Ready: tap takes one step back.
  const onClick = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    if (tab === 'active') onAdvance();
    else if (tab === 'ready') onRecall();
  };

  return (
    <button
      type="button"
      disabled={readOnly}
      onClick={onClick}
      onPointerDown={() => {
        longPressed.current = false;
        if (tab !== 'active' || item.itemStatus === 'PENDING') return;
        timer.current = window.setTimeout(() => {
          longPressed.current = true;
          onRecall();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={`flex min-h-16 w-full select-none items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ease-[var(--ease-out)] ${
        item.itemStatus === 'TICKED' ? 'bg-saffron/40' : item.itemStatus === 'CLEARED' ? 'bg-raised' : 'bg-cream hover:bg-raised'
      }`}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
        done ? 'border-ink bg-ink text-cream' : 'border-ink/40'
      }`}>
        {done && <Check size={18} strokeWidth={2} />}
      </span>
      <span className={`flex-1 text-xl leading-tight ${item.itemStatus === 'CLEARED' ? 'text-ink-2 line-through' : ''}`}>
        <span className="font-medium tabular-nums">{item.quantity}×</span> {item.name}
      </span>
    </button>
  );
}
