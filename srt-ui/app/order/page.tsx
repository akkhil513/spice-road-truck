'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Minus, Plus, Printer, TriangleAlert, X } from 'lucide-react';
import { CartItem, useCart } from '@/lib/cartContext';
import PageHeader from '@/components/PageHeader';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'https://api.spiceroadtruck.com';

// These mirror server settings (srt.orders.max-lines, srt.orders.max-quantity, srt.orders.tax-rate).
// The server enforces them and prices every order itself. The tax shown before ordering is only an estimate.
const MAX_LINES = 25;
const MAX_QUANTITY = 20;
const ESTIMATED_TAX_RATE = 0.08;

type Step = 'cart' | 'details' | 'receipt';

interface PlacedOrder {
  orderNumber: string;
  items: { name: string; price: number; quantity: number }[];
  subtotal: number;
  tax: number;
  grandTotal: number;
  placedAt: string;
}

interface OrderResponse {
  orderNumber: string;
  items: { name: string; price: number; quantity: number }[];
  subtotal: number;
  tax: number;
  grandTotal: number;
}

function isOrderResponse(value: unknown): value is OrderResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.orderNumber === 'string' && v.orderNumber !== ''
    && Array.isArray(v.items)
    && typeof v.subtotal === 'number' && typeof v.tax === 'number' && typeof v.grandTotal === 'number';
}

/** The server's reason for a rejected order, when it sent a short plain one. */
async function rejectionMessage(res: Response): Promise<string> {
  const fallback = 'The order could not be placed. Check your order and try again';
  if (res.status !== 400 && res.status !== 409) return fallback;
  try {
    const text = (await res.text()).trim();
    if (!text) return fallback;
    try {
      const body: unknown = JSON.parse(text);
      const message = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).message : undefined;
      if (typeof message === 'string' && message.length > 0 && message.length < 200) return message;
    } catch {
      if (text.length < 200 && !text.startsWith('<')) return text;
    }
  } catch {
    // Unreadable body: use the fallback.
  }
  return fallback;
}

const money = (value: number) => `$${value.toFixed(2)}`;

const iconProps = { size: 16, strokeWidth: 1.5 } as const;
const fieldClass =
  'h-11 w-full rounded-control border border-line bg-card px-3 text-[15px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';
const primaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-control bg-accent px-6 text-[15px] font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60';
const secondaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-control border border-line bg-card px-6 text-[15px] font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';
const stepButton =
  'flex h-9 w-9 items-center justify-center rounded-control border border-line bg-card text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40';

const STEPS: { id: Step; label: string }[] = [
  { id: 'cart', label: 'Cart' },
  { id: 'details', label: 'Your details' },
  { id: 'receipt', label: 'Confirmation' },
];

function Rule() {
  return <div className="my-4 border-t border-dashed border-ink/20" />;
}

function Ticket({ title, lines, subtotal, tax, total, taxEstimated, children }: {
  title: string;
  lines: { name: string; price: number; quantity: number }[];
  subtotal: number;
  tax: number;
  total: number;
  taxEstimated: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-card border border-line bg-card p-5">
      <p className="font-mono text-xs text-ink-3">{title}</p>
      <Rule />
      <ul className="space-y-2 text-[13px]">
        {lines.map((line, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="text-ink">{line.name} <span className="text-ink-3">x {line.quantity}</span></span>
            <span className="tabular-nums text-ink-2">{money(line.price * line.quantity)}</span>
          </li>
        ))}
      </ul>
      <Rule />
      <div className="space-y-1 text-[13px] text-ink-2">
        <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{money(subtotal)}</span></div>
        <div className="flex justify-between">
          <span>{taxEstimated ? 'Tax (estimated)' : 'Tax'}</span><span className="tabular-nums">{money(tax)}</span>
        </div>
      </div>
      <Rule />
      <div className="flex justify-between text-base font-medium text-ink">
        <span>Total</span><span className="tabular-nums">{money(total)}</span>
      </div>
      {children}
    </div>
  );
}

export default function OrderPage() {
  const { items, updateQuantity, removeItem, total, totalItems, clearCart } = useCart();
  const [step, setStep] = useState<Step>('cart');
  const [form, setForm] = useState({ name: '', email: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);

  const estimatedTax = total * ESTIMATED_TAX_RATE;
  const estimatedTotal = total + estimatedTax;
  const tooManyLines = items.length > MAX_LINES;

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      // Only ids and quantities are sent. The server prices the order from its own menu.
      const res = await fetch(`${API_BASE}/srt/v1/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: form.name.trim(),
          customerEmail: form.email.trim(),
          items: items.map((i: CartItem) => ({ id: i.id, quantity: i.quantity })),
        }),
      });

      if (!res.ok) {
        setError(await rejectionMessage(res));
        return;
      }

      const saved: unknown = await res.json();
      if (!isOrderResponse(saved)) {
        setError('The order could not be confirmed. Check your connection and try again');
        return;
      }

      setPlaced({
        orderNumber: saved.orderNumber,
        items: saved.items,
        subtotal: saved.subtotal,
        tax: saved.tax,
        grandTotal: saved.grandTotal,
        placedAt: new Date().toLocaleString('en-US', {
          month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
        }),
      });
      clearCart();
      setStep('receipt');
    } catch {
      setError('The order could not be placed. Check your connection and try again');
    } finally {
      setLoading(false);
    }
  };

  if (items.length === 0 && step !== 'receipt') {
    return (
      <div className="flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center px-6 pt-16 text-center">
        <h1 className="font-display text-4xl tracking-[-0.02em] text-ink">Your order is empty</h1>
        <p className="mt-3 text-ink-2">Add dishes from the menu to start an order</p>
        <Link href="/menu" className={`${primaryButton} mt-8`}>See the menu</Link>
      </div>
    );
  }

  return (
    <div className="pt-16">
      <PageHeader title={step === 'receipt' ? 'Order received' : 'Your order'} tone="saffron" />
      <div className="mx-auto max-w-5xl px-6 pb-24 pt-12">

        <ol className="mt-6 flex gap-6 text-sm" aria-label="Order steps">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={step === s.id ? 'step' : undefined}
              className={step === s.id ? 'font-medium text-ink' : 'text-ink-3'}>
              <span className="tabular-nums">{i + 1}</span> {s.label}
            </li>
          ))}
        </ol>

        {/* CART */}
        {step === 'cart' && (
          <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_340px]">
            <div>
              <h2 className="mb-2 text-base font-medium text-ink">
                {totalItems} {totalItems === 1 ? 'item' : 'items'}
              </h2>
              <ul className="border-t border-line">
                {items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line py-4">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="text-base font-medium text-ink">{item.name}</p>
                      <p className="text-sm tabular-nums text-ink-3">{money(item.price)} each</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQuantity(item.id, item.quantity - 1)} aria-label={`Remove one ${item.name}`} className={stepButton}>
                        <Minus {...iconProps} />
                      </button>
                      <span className="w-8 text-center text-[15px] tabular-nums text-ink">{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= MAX_QUANTITY}
                        aria-label={`Add one more ${item.name}`} className={stepButton}>
                        <Plus {...iconProps} />
                      </button>
                    </div>
                    <p className="w-20 text-right text-[15px] font-medium tabular-nums text-ink">{money(item.price * item.quantity)}</p>
                    <button onClick={() => removeItem(item.id)} aria-label={`Remove ${item.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-control text-ink-3 transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised hover:text-ink">
                      <X {...iconProps} />
                    </button>
                  </li>
                ))}
              </ul>
              <Link href="/menu" className="mt-6 inline-block text-[15px] font-medium text-accent transition-colors duration-150 ease-[var(--ease-out)] hover:text-accent-strong">
                Add more dishes
              </Link>
            </div>

            <div className="lg:sticky lg:top-24 lg:self-start">
              <Ticket title="Order summary" lines={items} subtotal={total} tax={estimatedTax} total={estimatedTotal} taxEstimated>
                {tooManyLines && (
                  <p role="alert" className="mt-4 flex items-start gap-2 text-[13px] text-negative">
                    <TriangleAlert size={16} strokeWidth={1.5} className="mt-px shrink-0" />
                    An order can have at most {MAX_LINES} different dishes. Remove {items.length - MAX_LINES} to continue
                  </p>
                )}
                <button onClick={() => setStep('details')} disabled={tooManyLines} className={`${primaryButton} mt-5 w-full`}>
                  Continue
                </button>
              </Ticket>
            </div>
          </div>
        )}

        {/* DETAILS */}
        {step === 'details' && (
          <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_340px]">
            <form onSubmit={placeOrder} className="flex max-w-lg flex-col gap-5">
              <label className="text-sm text-ink-2">
                Full name
                <input className={`${fieldClass} mt-1`} value={form.name} required maxLength={60} autoComplete="name"
                  onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="text-sm text-ink-2">
                Email
                <input className={`${fieldClass} mt-1`} type="email" value={form.email} required autoComplete="email"
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </label>

              <p className="rounded-control border border-line bg-raised px-4 py-3 text-sm text-ink-2">
                You pay when you pick up your order
              </p>

              {error && (
                <p role="alert" className="flex items-start gap-2 text-[13px] text-negative">
                  <TriangleAlert size={16} strokeWidth={1.5} className="mt-px shrink-0" /> {error}
                </p>
              )}

              <div className="flex gap-3">
                <button type="button" onClick={() => { setError(''); setStep('cart'); }} className={secondaryButton}>Back</button>
                <button type="submit" disabled={loading} className={`${primaryButton} flex-1`}>
                  {loading ? 'Placing order' : 'Place order'}
                </button>
              </div>
            </form>

            <div className="lg:sticky lg:top-24 lg:self-start">
              <Ticket title="Order summary" lines={items} subtotal={total} tax={estimatedTax} total={estimatedTotal} taxEstimated />
            </div>
          </div>
        )}

        {/* CONFIRMATION */}
        {step === 'receipt' && placed && (
          <div className="mt-10 max-w-md">
            <div id="receipt" className="rounded-card border border-line bg-card p-6">
              <p className="font-mono text-xs text-ink-3">Spice Road Truck, Atlanta, GA</p>
              <Rule />
              <p className="text-sm text-ink-2">Order number</p>
              <p className="mt-1 font-mono text-3xl tabular-nums text-ink">{placed.orderNumber}</p>
              <p className="mt-1 text-[13px] text-ink-3">{placed.placedAt}</p>
              <Rule />
              <ul className="space-y-2 text-[14px]">
                {placed.items.map((line, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="text-ink">{line.name} <span className="text-ink-3">x {line.quantity}</span></span>
                    <span className="tabular-nums text-ink-2">{money(line.price * line.quantity)}</span>
                  </li>
                ))}
              </ul>
              <Rule />
              <div className="space-y-1 text-[13px] text-ink-2">
                <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{money(placed.subtotal)}</span></div>
                <div className="flex justify-between"><span>Tax</span><span className="tabular-nums">{money(placed.tax)}</span></div>
              </div>
              <Rule />
              <div className="flex justify-between text-lg font-medium text-ink">
                <span>Total</span><span className="tabular-nums">{money(placed.grandTotal)}</span>
              </div>
              <p className="mt-4 text-sm text-ink-2">Pay at pickup</p>
            </div>

            <div className="mt-6 flex gap-3 print:hidden">
              <button onClick={() => window.print()} className={secondaryButton}>
                <Printer {...iconProps} /> Print receipt
              </button>
              <Link href="/menu" className={primaryButton}>Back to menu</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
