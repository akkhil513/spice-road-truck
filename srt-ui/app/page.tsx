'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Flame, Pencil, Plus, X } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { getAllDishes } from '@/lib/api';
import Reveal from '@/components/Reveal';

interface ScheduleItem {
  day: string;
  time: string;
  location: string;
  address: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SCHEDULE_KEY = 'srt-schedule';

const defaultSchedule: ScheduleItem[] = [
  { day: 'Thursday', time: '11:00 AM - 7:00 PM', location: 'North Georgia Premium Outlet', address: 'Near LOFT Outlet' },
  { day: 'Friday', time: '11:00 AM - 7:00 PM', location: 'North Georgia Premium Outlet', address: 'Near LOFT Outlet' },
  { day: 'Saturday', time: '10:00 AM - 9:00 PM', location: 'North Georgia Premium Outlet', address: 'Near LOFT Outlet' },
  { day: 'Sunday', time: '1:00 PM - 6:00 PM', location: 'North Georgia Premium Outlet', address: 'Near LOFT Outlet' },
];

const services = [
  { title: 'Birthday party', description: 'A live food truck for your party' },
  { title: 'Corporate events', description: 'Indo-American street food for your team and clients' },
  { title: 'Graduation party', description: 'Food for a graduation celebration' },
  { title: 'Wedding catering', description: 'Live tandoor grill catering for your wedding' },
  { title: 'Pooja and housewarming', description: 'Pure vegetarian live catering for religious and cultural events' },
  { title: 'Private events', description: 'We bring the truck to you, for any occasion' },
];

interface ScheduleRow {
  item: ScheduleItem;
  index: number;
  date: Date | null;
  isToday: boolean;
  order: number;
}

function isScheduleItem(value: unknown): value is ScheduleItem {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return ['day', 'time', 'location', 'address'].every((key) => typeof v[key] === 'string');
}

function loadSchedule(): ScheduleItem[] {
  try {
    const raw = localStorage.getItem(SCHEDULE_KEY);
    if (!raw) return defaultSchedule;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every(isScheduleItem)) return parsed;
  } catch {
    // Unreadable saved value: fall back to the default schedule.
  }
  return defaultSchedule;
}

/** Each weekday maps to its next occurrence, today included, sorted soonest first. */
function toRows(schedule: ScheduleItem[], now: Date): ScheduleRow[] {
  return schedule
    .map((item, index): ScheduleRow => {
      const dayIndex = WEEKDAYS.indexOf(item.day);
      if (dayIndex === -1) return { item, index, date: null, isToday: false, order: 99 };
      const diff = (dayIndex - now.getDay() + 7) % 7;
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
      return { item, index, date, isToday: diff === 0, order: diff };
    })
    .sort((a, b) => a.order - b.order);
}

const formatDate = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const STRIP = [
  'Tandoori Kebabs', 'Biryani', 'Pulav', 'Frankies', 'Momos', 'Chats', 'Kati Roll',
  'Indo-Chinese', 'Naans and Breads', 'Burgers', 'Falooda', 'Curries',
];

interface CategoryTile {
  name: string;
  count: number;
  first: number;
}

const TILE_STYLES = [
  'bg-chili text-cream',
  'bg-char text-cream',
  'bg-saffron text-ink',
  'bg-raised text-ink',
];

const fieldClass =
  'h-10 w-full rounded-control border border-line bg-card px-3 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';
const saffronButton =
  'inline-flex h-12 items-center justify-center gap-2 rounded-control bg-saffron px-6 text-base font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-[#e6a022]';
const outlineLightButton =
  'inline-flex h-12 items-center justify-center gap-2 rounded-control border border-cream/40 px-6 text-base font-medium text-cream transition-colors duration-150 ease-[var(--ease-out)] hover:bg-cream/10';
const secondaryButton =
  'inline-flex h-12 items-center justify-center gap-2 rounded-control border border-line bg-card px-6 text-base font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';
const smallButton =
  'inline-flex h-8 items-center gap-1 rounded-control px-2 text-[13px] text-ink-2 transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised hover:text-ink';

export default function Home() {
  const { isAdmin } = useAuth();
  const [schedule, setSchedule] = useState<ScheduleItem[]>(defaultSchedule);
  const [now, setNow] = useState<Date | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<ScheduleItem | null>(null);
  const [tiles, setTiles] = useState<CategoryTile[]>([]);

  // Saved schedule and today's date are read on the client only, so the static page never shows build-time dates.
  useEffect(() => {
    setSchedule(loadSchedule());
    setNow(new Date());
  }, []);

  // Category tiles come from the live menu. If the menu cannot load, the section is simply left out.
  useEffect(() => {
    let cancelled = false;
    getAllDishes()
      .then((dishes) => {
        if (cancelled) return;
        const byName = new Map<string, CategoryTile>();
        dishes.forEach((dish, i) => {
          const idNumber = Number((dish.id ?? '').replace(/\D/g, ''));
          const order = Number.isFinite(idNumber) && idNumber > 0 ? idNumber : i;
          const current = byName.get(dish.category);
          if (current) {
            current.count += 1;
            current.first = Math.min(current.first, order);
          } else {
            byName.set(dish.category, { name: dish.category, count: 1, first: order });
          }
        });
        setTiles([...byName.values()].sort((a, b) => a.first - b.first));
      })
      .catch(() => {
        // Menu unavailable: no tiles are shown.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = (next: ScheduleItem[]) => {
    setSchedule(next);
    try {
      localStorage.setItem(SCHEDULE_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the change stays for this visit only.
    }
  };

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditForm({ ...schedule[index] });
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditForm(null);
  };

  const saveEdit = (index: number) => {
    if (!editForm || !editForm.location.trim()) return;
    persist(schedule.map((item, i) => (i === index ? editForm : item)));
    cancelEdit();
  };

  const removeDay = (index: number) => {
    if (!confirm(`Remove ${schedule[index].day} from the schedule?`)) return;
    persist(schedule.filter((_, i) => i !== index));
  };

  const addDay = () => {
    const added: ScheduleItem = { day: 'Thursday', time: '12:00 PM - 6:00 PM', location: '', address: '' };
    persist([...schedule, added]);
    setEditingIndex(schedule.length);
    setEditForm(added);
  };

  const rows: ScheduleRow[] = now
    ? toRows(schedule, now)
    : schedule.map((item, index) => ({ item, index, date: null, isToday: false, order: index }));
  const nextStop = rows.find((row) => row.date !== null) ?? null;

  const marquee = [...STRIP, ...STRIP];

  return (
    <div className="pt-16">

      {/* HERO */}
      <section className="relative overflow-hidden bg-chili text-cream">
        <div className="bg-dots absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 pb-16 pt-16 lg:min-h-[calc(100svh-4rem-3.5rem)] lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div>
            <h1 className="animate-rise font-display text-[44px] leading-[1.02] tracking-[-0.03em] sm:text-6xl lg:text-7xl">
              Indo-American street food, grilled live in Atlanta
            </h1>
            <p className="animate-rise mt-6 max-w-[34rem] text-lg leading-[28px] text-cream/85" style={{ animationDelay: '120ms' }}>
              Tandoor kebabs, Frankies, biryani and burgers. Order ahead or find the truck this week
            </p>
            <div className="animate-rise mt-8 flex flex-wrap gap-3" style={{ animationDelay: '220ms' }}>
              <Link href="/order" className={saffronButton}>Order online</Link>
              <Link href="/menu" className={outlineLightButton}>See the menu</Link>
            </div>

            {/* Next stop, shaped like a ticket */}
            <div className="min-h-[132px]">
              {nextStop && nextStop.date && (
                <div className="animate-rise relative mt-10 flex max-w-lg overflow-hidden rounded-card bg-cream text-ink shadow-[0_12px_32px_rgba(0,0,0,0.25)]" style={{ animationDelay: '340ms' }}>
                  <div className="w-36 shrink-0 p-5">
                    <p className="font-mono text-xs text-ink-3">Next stop</p>
                    <p className="mt-2 font-display text-3xl leading-none tracking-[-0.02em]">{nextStop.item.day}</p>
                    <p className={`mt-2 text-sm tabular-nums ${nextStop.isToday ? 'font-medium text-accent' : 'text-ink-2'}`}>
                      {nextStop.isToday ? 'Today' : formatDate(nextStop.date)}
                    </p>
                  </div>
                  <div className="relative border-l border-dashed border-ink/25">
                    <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-chili" aria-hidden="true" />
                    <span className="absolute -bottom-2 -left-2 h-4 w-4 rounded-full bg-chili" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 p-5">
                    <p className="text-base font-medium tabular-nums">{nextStop.item.time}</p>
                    <p className="mt-2 text-[15px] text-ink">{nextStop.item.location}</p>
                    <p className="mt-1 text-sm text-ink-2">{nextStop.item.address}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Truck on the road */}
          <div className="relative">
            <img
              src="/images/hero/truck.png"
              alt="Spice Road Truck"
              className="animate-drive-in relative z-10 mx-auto h-auto w-full max-w-[560px] drop-shadow-[0_16px_16px_rgba(0,0,0,0.3)]"
            />
            <div className="relative -mt-3 h-6 rounded-full bg-char/80" aria-hidden="true">
              <div className="road-dashes absolute inset-x-6 top-1/2 h-1 -translate-y-1/2 opacity-90" />
            </div>
          </div>
        </div>
      </section>

      {/* STRIP */}
      <div className="overflow-hidden bg-saffron py-2 text-ink" aria-hidden="true">
        <div className="animate-marquee flex w-max gap-8 whitespace-nowrap">
          {marquee.map((label, i) => (
            <span key={i} className="flex items-center gap-8 font-display text-sm tracking-normal">
              {label}
              <Flame size={14} strokeWidth={1.5} />
            </span>
          ))}
        </div>
      </div>

      {/* CATEGORIES */}
      {tiles.length > 0 && (
        <section className="py-24">
          <div className="mx-auto max-w-7xl px-6">
            <Reveal>
              <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-4xl tracking-[-0.02em] sm:text-5xl">What we serve</h2>
                  <p className="mt-2 text-base text-ink-2">{tiles.length} categories on the menu</p>
                </div>
                <Link href="/menu" className="inline-flex items-center gap-1 text-[15px] font-medium text-accent transition-colors duration-150 ease-[var(--ease-out)] hover:text-accent-strong">
                  Full menu <ArrowRight size={16} strokeWidth={1.5} />
                </Link>
              </div>
            </Reveal>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {tiles.slice(0, 12).map((tile, i) => (
                <Reveal key={tile.name} delay={(i % 4) * 70}>
                  <Link
                    href="/menu"
                    className={`group relative flex h-40 flex-col justify-between overflow-hidden rounded-card p-5 transition-transform duration-300 ease-[var(--ease-out)] hover:-translate-y-1 ${TILE_STYLES[i % TILE_STYLES.length]}`}
                  >
                    <span className="font-display text-[26px] leading-[1.1] tracking-[-0.01em]">{tile.name}</span>
                    <span className="flex items-center justify-between text-sm tabular-nums opacity-80">
                      {tile.count} dishes
                      <ArrowRight size={16} strokeWidth={1.5} className="transition-transform duration-300 ease-[var(--ease-out)] group-hover:translate-x-1" />
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* SCHEDULE */}
      <section className="bg-raised py-24">
        <div className="mx-auto max-w-7xl px-6">
          <Reveal>
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-4xl tracking-[-0.02em] sm:text-5xl">This week</h2>
                <p className="mt-2 text-base text-ink-2">Where to find the truck</p>
              </div>
              {isAdmin && <p className="text-xs text-ink-3">Admin mode: every day is editable</p>}
            </div>
          </Reveal>

          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {rows.map(({ item, index, date, isToday }, i) => (
              <li key={index}>
                <Reveal delay={i * 70}>
                  <div className={`relative overflow-hidden rounded-card shadow-[0_6px_16px_rgba(31,27,22,0.08)] ${isToday ? 'bg-saffron text-ink' : 'bg-card text-ink'}`}>
                    {editingIndex === index && editForm ? (
                      <div className="grid gap-3 p-5">
                        <label className="text-xs text-ink-2">
                          Day
                          <select className={`${fieldClass} mt-1`} value={editForm.day}
                            onChange={(e) => setEditForm({ ...editForm, day: e.target.value })}>
                            {WEEKDAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                          </select>
                        </label>
                        <label className="text-xs text-ink-2">
                          Time
                          <input className={`${fieldClass} mt-1`} value={editForm.time} placeholder="11:00 AM - 7:00 PM"
                            onChange={(e) => setEditForm({ ...editForm, time: e.target.value })} />
                        </label>
                        <label className="text-xs text-ink-2">
                          Location
                          <input className={`${fieldClass} mt-1`} value={editForm.location}
                            onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} />
                        </label>
                        <label className="text-xs text-ink-2">
                          Address
                          <input className={`${fieldClass} mt-1`} value={editForm.address}
                            onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} />
                        </label>
                        <div className="flex gap-2">
                          <button onClick={() => saveEdit(index)} disabled={!editForm.location.trim()}
                            className="inline-flex h-9 items-center gap-1 rounded-control bg-accent px-4 text-sm font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:opacity-60">
                            <Check size={16} strokeWidth={1.5} /> Save
                          </button>
                          <button onClick={cancelEdit}
                            className="inline-flex h-9 items-center gap-1 rounded-control border border-line bg-card px-4 text-sm font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised">
                            <X size={16} strokeWidth={1.5} /> Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="p-5 pb-6">
                          <p className="font-mono text-xs opacity-70">{isToday ? 'Today' : date ? formatDate(date) : ' '}</p>
                          <p className="mt-2 font-display text-4xl leading-none tracking-[-0.02em]">{item.day}</p>
                        </div>
                        <div className="relative border-t border-dashed border-ink/25">
                          <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-raised" aria-hidden="true" />
                          <span className="absolute -right-2 -top-2 h-4 w-4 rounded-full bg-raised" aria-hidden="true" />
                        </div>
                        <div className="p-5 pt-6">
                          <p className="text-base font-medium tabular-nums">{item.time}</p>
                          <p className="mt-2 text-[15px]">{item.location}</p>
                          <p className="mt-1 text-sm opacity-70">{item.address}</p>
                          {isAdmin && (
                            <div className="mt-4 flex gap-1">
                              <button onClick={() => startEdit(index)} className={smallButton}>
                                <Pencil size={14} strokeWidth={1.5} /> Edit
                              </button>
                              <button onClick={() => removeDay(index)} aria-label={`Remove ${item.day}`} className={smallButton}>
                                <X size={14} strokeWidth={1.5} />
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>

          {isAdmin && (
            <button onClick={addDay} className={`${secondaryButton} mt-8 h-10 text-sm`}>
              <Plus size={16} strokeWidth={1.5} /> Add day
            </button>
          )}
        </div>
      </section>

      {/* ABOUT */}
      <section className="relative overflow-hidden bg-char py-24 text-cream">
        <div className="bg-dots absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-24">
          <Reveal>
            <h2 className="font-display text-4xl leading-[1.08] tracking-[-0.02em] sm:text-6xl">
              A truck with a live tandoor grill
            </h2>
            <ul className="mt-10 grid max-w-md gap-3">
              {['Live tandoor grill', 'Set your own spice level', 'Vegetarian and non-vegetarian dishes'].map((fact) => (
                <li key={fact} className="flex items-center gap-3 border-b border-cream/15 pb-3 text-[17px]">
                  <Flame size={18} strokeWidth={1.5} className="shrink-0 text-saffron" /> {fact}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={120}>
            <div className="max-w-[36rem] text-base leading-[26px] text-cream/80">
              <p>
                Spice Road Truck serves Indian fusion and authentic classics in Atlanta, GA. We cook on a live tandoor grill,
                serve Frankies, and let you set your own spice level.
              </p>
              <p className="mt-4">
                The menu has vegetarian and non-vegetarian dishes inspired by American, Asian and Indian cooking.
              </p>
              <p className="mt-4">
                We also run a truck dedicated to pure vegetarian catering for events like pujas, housewarmings and corporate
                functions across Atlanta.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/menu" className={saffronButton}>See the menu</Link>
                <Link href="/catering" className={outlineLightButton}>Book catering</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* CATERING */}
      <section className="relative overflow-hidden bg-saffron py-24 text-ink">
        <div className="bg-dots-dark absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-6">
          <Reveal>
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-4xl tracking-[-0.02em] sm:text-5xl">Catering</h2>
                <p className="mt-2 text-base text-ink/75">We bring the truck to your event</p>
              </div>
              <Link href="/catering" className="inline-flex items-center gap-1 text-[15px] font-medium text-ink underline-offset-4 hover:underline">
                Request to book <ArrowRight size={16} strokeWidth={1.5} />
              </Link>
            </div>
          </Reveal>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service, i) => (
              <li key={service.title} className="flex">
                <Reveal delay={(i % 3) * 70} className="w-full">
                  <div className="h-full rounded-card bg-cream p-6 transition-transform duration-300 ease-[var(--ease-out)] hover:-translate-y-1">
                    <p className="font-display text-2xl leading-[1.15] tracking-[-0.01em]">{service.title}</p>
                    <p className="mt-2 text-[15px] leading-[22px] text-ink-2">{service.description}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ORDER */}
      <section className="relative overflow-hidden bg-chili py-24 text-cream">
        <div className="bg-dots absolute inset-0" aria-hidden="true" />
        <Reveal className="relative mx-auto max-w-3xl px-6 text-center">
          <h2 className="font-display text-5xl leading-[1.05] tracking-[-0.02em] sm:text-6xl">Order ahead for pickup</h2>
          <p className="mt-4 text-lg text-cream/85">Browse the menu and place your order online</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/order" className={saffronButton}>Order online</Link>
            <Link href="/menu" className={outlineLightButton}>See the menu</Link>
          </div>
        </Reveal>
      </section>

    </div>
  );
}
