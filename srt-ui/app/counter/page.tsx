'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Minus, Plus, WifiOff } from 'lucide-react';
import PinPad from '@/components/pos/PinPad';
import { Dish, getAllDishes } from '@/lib/api';
import {
  CounterLine, CounterOrder, OrderType, createOrder, discardOrder, holdOrder, listOrders, pickupOrder,
  replaceItems, resumeOrder, sendOrder,
} from '@/lib/counterApi';
import { loadSession, PinSession, pinLogin, pinLogout, PosError } from '@/lib/pos';

type View = 'new' | 'open' | 'past';

const IDLE_LOCK_MS = 120000;
const POLL_MS = 5000;

interface Editing {
  sk: string;
  orderVersion: number;
  status: string;
}

const money = (n: number) => `$${n.toFixed(2)}`;

function numericId(d: Dish): number {
  const n = Number(d.id);
  return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
}

function problem(e: unknown): string {
  if (e instanceof PosError) {
    if (e.status === 409) return 'Someone changed this order. The list was refreshed, try again';
    if (e.status === 403) return 'This PIN cannot use the counter screen';
    if (e.status === 0) return 'No connection to the server';
    try {
      const body: unknown = JSON.parse(e.message);
      if (typeof body === 'object' && body !== null && typeof (body as Record<string, unknown>).message === 'string') {
        return (body as { message: string }).message;
      }
    } catch {
      // Not JSON: shown as is.
    }
    return e.message;
  }
  return 'Something went wrong, try again';
}

const btn =
  'inline-flex h-12 items-center justify-center gap-2 rounded-control px-5 text-[15px] font-medium transition-colors duration-150 ease-[var(--ease-out)] disabled:opacity-40';
const btnLight = `${btn} bg-cream text-ink hover:bg-cream/90`;
const btnGhost = `${btn} border border-cream/25 text-cream hover:bg-cream/10`;
const btnChili = `${btn} bg-chili text-cream hover:bg-chili-deep`;
const tabClass = (active: boolean) =>
  `inline-flex h-11 items-center rounded-control px-4 text-[15px] font-medium transition-colors duration-150 ease-[var(--ease-out)] ${
    active ? 'bg-cream text-ink' : 'text-cream/80 hover:bg-cream/10'
  }`;
const fieldClass =
  'h-12 w-full rounded-control border border-cream/25 bg-transparent px-3 text-[15px] text-cream placeholder:text-cream/40 focus:border-saffron focus:outline-none';

export default function CounterPage() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<PinSession | null>(null);
  const [view, setView] = useState<View>('new');
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [menuError, setMenuError] = useState(false);
  const [category, setCategory] = useState('');
  const [cart, setCart] = useState<Record<string, CounterLine>>({});
  const [orderType, setOrderType] = useState<OrderType>('TO_GO');
  const [table, setTable] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [orders, setOrders] = useState<CounterOrder[]>([]);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');

  const tokenRef = useRef<string | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSession(loadSession());
    setReady(true);
  }, []);

  useEffect(() => {
    tokenRef.current = session?.token ?? null;
  }, [session]);

  const clearDraft = useCallback(() => {
    setCart({});
    setOrderType('TO_GO');
    setTable('');
    setName('');
    setPhone('');
    setEditing(null);
  }, []);

  const endSession = useCallback(() => {
    setSession(null);
    setOrders([]);
    clearDraft();
    setView('new');
  }, [clearDraft]);

  const lock = useCallback(() => {
    const token = tokenRef.current;
    if (token) void pinLogout(token);
    endSession();
  }, [endSession]);

  // Menu, loaded once after sign-in.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    getAllDishes()
      .then((all) => {
        if (cancelled) return;
        const usable = all.filter((d) => d.id).sort((a, b) => numericId(a) - numericId(b));
        setDishes(usable);
        setCategory((c) => c || usable[0]?.category || '');
        setMenuError(false);
      })
      .catch(() => {
        if (!cancelled) setMenuError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  const categories = useMemo(() => Array.from(new Set(dishes.map((d) => d.category))), [dishes]);
  const visibleDishes = useMemo(() => dishes.filter((d) => d.category === category), [dishes, category]);

  const loadOrders = useCallback(async (state: 'open' | 'past') => {
    const token = tokenRef.current;
    if (!token) return;
    try {
      setOrders(await listOrders(token, state));
      setOffline(false);
    } catch (e) {
      if (e instanceof PosError && e.status === 401) endSession();
      else if (e instanceof PosError && e.status === 403) setNotice(problem(e));
      else setOffline(true);
    }
  }, [endSession]);

  useEffect(() => {
    if (!session || view === 'new') return;
    const state = view === 'open' ? 'open' : 'past';
    void loadOrders(state);
    const timer = setInterval(() => {
      if (!document.hidden) void loadOrders(state);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [session, view, loadOrders]);

  // Locks the screen after two minutes without a touch.
  useEffect(() => {
    if (!session) return;
    const reset = () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(lock, IDLE_LOCK_MS);
    };
    reset();
    const events = ['pointerdown', 'keydown'] as const;
    events.forEach((ev) => window.addEventListener(ev, reset));
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [session, lock]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const lines = Object.values(cart);
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const tableNumber = Number(table);
  const tableOk = orderType === 'TO_GO' || (Number.isInteger(tableNumber) && tableNumber >= 1 && tableNumber <= 99);
  const canSubmit = itemCount > 0 && tableOk && !busy;
  const dineIn = orderType === 'DINE_IN';

  const add = (dish: Dish) => {
    if (!dish.id) return;
    const id = dish.id;
    setCart((prev) => ({
      ...prev,
      [id]: { id, name: dish.name, price: dish.price, quantity: (prev[id]?.quantity ?? 0) + 1 },
    }));
  };

  const change = (id: string, delta: number) => {
    setCart((prev) => {
      const line = prev[id];
      if (!line) return prev;
      const quantity = line.quantity + delta;
      if (quantity <= 0) {
        const { [id]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [id]: { ...line, quantity } };
    });
  };

  const payloadItems = () => lines.map((l) => ({ id: l.id, quantity: l.quantity }));

  /** Saves the draft: creates the order, or replaces the lines of the one being edited. */
  const save = async (token: string): Promise<CounterOrder> => {
    if (editing) return replaceItems(token, editing.sk, editing.orderVersion, payloadItems());
    return createOrder(token, {
      source: 'COUNTER',
      orderType,
      ...(dineIn ? { tableNumber } : {}),
      customerName: name.trim(),
      ...(phone.trim() ? { customerPhone: phone.trim() } : {}),
      items: payloadItems(),
    });
  };

  const run = async (action: (token: string) => Promise<string>) => {
    const token = tokenRef.current;
    if (!token || busy) return;
    setBusy(true);
    try {
      setNotice(await action(token));
    } catch (e) {
      if (e instanceof PosError && e.status === 401) endSession();
      else {
        setNotice(problem(e));
        if (e instanceof PosError && e.status === 409) void loadOrders('open');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitSend = () =>
    run(async (token) => {
      const saved = await save(token);
      await sendOrder(token, saved.sk, saved.orderVersion ?? 1);
      clearDraft();
      return `${saved.orderNumber} sent to the kitchen`;
    });

  const submitSave = () =>
    run(async (token) => {
      const saved = await save(token);
      clearDraft();
      return `${saved.orderNumber} saved, not sent yet`;
    });

  const submitHold = () =>
    run(async (token) => {
      const saved = await save(token);
      await holdOrder(token, saved.sk);
      clearDraft();
      return `${saved.orderNumber} on hold`;
    });

  const submitDiscard = () => {
    if (!editing) {
      clearDraft();
      return Promise.resolve();
    }
    return run(async (token) => {
      await discardOrder(token, editing.sk);
      clearDraft();
      return 'Order discarded';
    });
  };

  const startEdit = (order: CounterOrder) => {
    const next: Record<string, CounterLine> = {};
    for (const l of order.items) {
      next[l.id] = { id: l.id, name: l.name, price: l.price, quantity: (next[l.id]?.quantity ?? 0) + l.quantity };
    }
    setCart(next);
    setOrderType(order.orderType ?? 'TO_GO');
    setTable(order.tableNumber != null ? String(order.tableNumber) : '');
    setName(order.customerName ?? '');
    setPhone(order.customerPhone ?? '');
    setEditing({ sk: order.sk, orderVersion: order.orderVersion ?? 1, status: order.status });
    setView('new');
  };

  const orderAction = (order: CounterOrder, kind: 'resume' | 'send' | 'pickup' | 'discard') =>
    run(async (token) => {
      if (kind === 'resume') await resumeOrder(token, order.sk);
      else if (kind === 'send') await sendOrder(token, order.sk, order.orderVersion ?? 1);
      else if (kind === 'pickup') await pickupOrder(token, order.sk);
      else await discardOrder(token, order.sk);
      await loadOrders('open');
      return { resume: 'Resumed', send: 'Sent to the kitchen', pickup: 'Picked up', discard: 'Discarded' }[kind];
    });

  if (!ready) return <div className="min-h-svh bg-char" />;

  if (!session) {
    return (
      <PinPad
        title="Counter"
        subtitle="Enter your PIN"
        onSubmit={async (pin) => {
          const s = await pinLogin(pin);
          if (s.stationId) {
            await pinLogout(s.token);
            throw new PosError('Station PINs work on the kitchen screen only', 403);
          }
          setSession(s);
        }}
      />
    );
  }

  const editable = !editing || editing.status === 'NEW' || editing.status === 'HELD';

  return (
    <div className="flex h-svh flex-col bg-char text-cream">
      <header className="flex items-center gap-2 border-b border-cream/10 px-4 py-3">
        <span className="mr-2 font-display text-2xl">Counter</span>
        <button type="button" className={tabClass(view === 'new')} onClick={() => setView('new')}>
          {editing ? `Editing ${editing.sk.split('_')[1] ?? ''}` : 'New order'}
        </button>
        <button type="button" className={tabClass(view === 'open')} onClick={() => setView('open')}>Open orders</button>
        <button type="button" className={tabClass(view === 'past')} onClick={() => setView('past')}>Today done</button>
        <span className="ml-auto text-[15px] text-cream/70">{session.name}</span>
        <button type="button" className={btnGhost} onClick={lock}>
          <Lock size={18} strokeWidth={1.5} /> Lock
        </button>
      </header>

      {offline && (
        <p className="flex items-center gap-2 bg-saffron px-4 py-2 text-[15px] text-ink">
          <WifiOff size={18} strokeWidth={1.5} /> No connection, retrying
        </p>
      )}
      {notice && <p role="status" className="bg-cream px-4 py-2 text-[15px] text-ink">{notice}</p>}

      {view === 'new' ? (
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_380px]">
          <section className="flex min-h-0 flex-col">
            <div className="flex gap-2 overflow-x-auto border-b border-cream/10 px-4 py-3">
              {categories.map((c) => (
                <button key={c} type="button" className={tabClass(c === category)} onClick={() => setCategory(c)}>{c}</button>
              ))}
            </div>
            {menuError && <p className="px-4 py-3 text-[15px] text-saffron">Menu did not load. Lock and sign in again to retry.</p>}
            <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-4 lg:grid-cols-3">
              {visibleDishes.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={!editable}
                  onClick={() => add(d)}
                  className="flex min-h-24 flex-col justify-between rounded-card bg-cream/10 p-3 text-left transition-colors duration-150 ease-[var(--ease-out)] hover:bg-cream/20 active:bg-cream/30 disabled:opacity-40"
                >
                  <span className="text-[15px] font-medium leading-snug">{d.name}</span>
                  <span className="mt-2 text-[15px] text-cream/70 tabular-nums">{money(d.price)}</span>
                </button>
              ))}
            </div>
          </section>

          <aside className="flex min-h-0 flex-col border-l border-cream/10">
            <div className="grid grid-cols-2 gap-2 p-4">
              {(['TO_GO', 'DINE_IN'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={!!editing}
                  className={tabClass(orderType === t) + ' justify-center disabled:opacity-60'}
                  onClick={() => setOrderType(t)}
                >
                  {t === 'TO_GO' ? 'To go' : 'Dine in'}
                </button>
              ))}
              {dineIn && (
                <input
                  className={fieldClass + ' col-span-2'}
                  inputMode="numeric"
                  placeholder="Table number (1-99)"
                  value={table}
                  disabled={!!editing}
                  onChange={(e) => setTable(e.target.value.replace(/\D/g, '').slice(0, 2))}
                />
              )}
              <input className={fieldClass} placeholder="Name (Walk-in)" maxLength={40} value={name} disabled={!!editing} onChange={(e) => setName(e.target.value)} />
              <input className={fieldClass} inputMode="tel" placeholder="Phone" maxLength={20} value={phone} disabled={!!editing} onChange={(e) => setPhone(e.target.value)} />
            </div>

            <ul className="min-h-0 flex-1 divide-y divide-cream/10 overflow-y-auto border-y border-cream/10">
              {lines.length === 0 && <li className="p-4 text-[15px] text-cream/60">Tap dishes to add them</li>}
              {lines.map((l) => (
                <li key={l.id} className="flex items-center gap-2 px-4 py-2">
                  <span className="min-w-0 flex-1 truncate text-[15px]">{l.name}</span>
                  <button type="button" aria-label={`Remove one ${l.name}`} disabled={!editable} onClick={() => change(l.id, -1)} className="flex h-10 w-10 items-center justify-center rounded-control bg-cream/10 hover:bg-cream/20 disabled:opacity-40">
                    <Minus size={18} strokeWidth={1.5} />
                  </button>
                  <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                  <button type="button" aria-label={`Add one ${l.name}`} disabled={!editable} onClick={() => change(l.id, 1)} className="flex h-10 w-10 items-center justify-center rounded-control bg-cream/10 hover:bg-cream/20 disabled:opacity-40">
                    <Plus size={18} strokeWidth={1.5} />
                  </button>
                </li>
              ))}
            </ul>

            <div className="space-y-2 p-4">
              <p className="flex justify-between text-[15px] text-cream/70">
                <span>{itemCount} items, before tax</span>
                <span className="tabular-nums">{money(subtotal)}</span>
              </p>
              {dineIn && <p className="text-[13px] text-saffron">Dine-in orders can be sent after payment (coming next)</p>}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={btnChili + ' col-span-2'} disabled={!canSubmit || dineIn || !editable} onClick={submitSend}>
                  Send to kitchen
                </button>
                <button type="button" className={btnLight} disabled={!canSubmit || !editable} onClick={submitSave}>Save</button>
                <button type="button" className={btnGhost} disabled={!canSubmit || !editable} onClick={submitHold}>Hold</button>
                <button type="button" className={btnGhost + ' col-span-2'} disabled={busy || (!editing && itemCount === 0)} onClick={() => void submitDiscard()}>
                  {editing ? 'Discard order' : 'Clear'}
                </button>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="grid flex-1 auto-rows-min gap-3 overflow-y-auto p-4 md:grid-cols-2 xl:grid-cols-3">
          {orders.length === 0 && <p className="text-[15px] text-cream/60">{view === 'open' ? 'No open orders' : 'Nothing finished yet today'}</p>}
          {orders.map((o) => {
            const unsent = !o.sentToKitchenAt;
            return (
              <article key={o.sk} className="flex flex-col gap-3 rounded-card bg-cream/10 p-4">
                <header className="flex items-baseline justify-between">
                  <h2 className="font-display text-2xl">{o.orderNumber}</h2>
                  <span className="text-[13px] uppercase tracking-wide text-saffron">{o.status === 'NEW' && !unsent ? 'In kitchen' : o.status.toLowerCase()}</span>
                </header>
                <p className="text-[15px] text-cream/70">
                  {o.orderType === 'DINE_IN' ? `Table ${o.tableNumber ?? ''}` : 'To go'} · {o.customerName || 'Walk-in'} · {money(o.grandTotal)} · {o.paymentStatus?.toLowerCase() ?? 'unpaid'}
                </p>
                <ul className="text-[15px]">
                  {o.items.map((l, i) => (
                    <li key={l.lineId ?? `${l.id}-${i}`}>{l.quantity} x {l.name}</li>
                  ))}
                </ul>
                {view === 'open' && (
                  <div className="mt-auto flex flex-wrap gap-2">
                    {unsent && (o.status === 'NEW' || o.status === 'HELD') && (
                      <button type="button" className={btnGhost} disabled={busy} onClick={() => startEdit(o)}>Edit</button>
                    )}
                    {o.status === 'HELD' && (
                      <button type="button" className={btnLight} disabled={busy} onClick={() => void orderAction(o, 'resume')}>Resume</button>
                    )}
                    {unsent && o.status === 'NEW' && o.orderType === 'TO_GO' && (
                      <button type="button" className={btnChili} disabled={busy} onClick={() => void orderAction(o, 'send')}>Send</button>
                    )}
                    {unsent && o.status === 'NEW' && o.orderType === 'DINE_IN' && (
                      <span className="self-center text-[13px] text-saffron">Payment needed to send</span>
                    )}
                    {o.status === 'READY' && (
                      <button type="button" className={btnChili} disabled={busy} onClick={() => void orderAction(o, 'pickup')}>Picked up</button>
                    )}
                    {unsent && (o.status === 'NEW' || o.status === 'HELD') && (
                      <button type="button" className={btnGhost} disabled={busy} onClick={() => void orderAction(o, 'discard')}>Discard</button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
