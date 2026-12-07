'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Minus, Plus } from 'lucide-react';
import { createDish, deleteDish, Dish, getAllDishes, updateDish } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import PageHeader from '@/components/PageHeader';
import { useCart } from '@/lib/cartContext';

/** Text the menu loader writes when a dish has no real description yet. It is not shown to customers. */
const PLACEHOLDER_DESCRIPTION = 'Description coming soon.';

const emptyForm = { name: '', description: '', price: '', category: '', imageUrl: '' };

const iconProps = { size: 16, strokeWidth: 1.5 } as const;

const fieldClass =
  'h-10 w-full rounded-control border border-line bg-page px-3 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';
const primaryButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-control bg-accent px-5 text-sm font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:opacity-60';
const secondaryButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-control border border-line bg-card px-5 text-sm font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';
const textButton =
  'text-[13px] text-ink-3 transition-colors duration-150 ease-[var(--ease-out)] hover:text-ink';
const stepButton =
  'flex h-9 w-9 items-center justify-center rounded-control border border-line bg-card text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';

const money = (value: number) => `$${value.toFixed(2)}`;

/** Dish ids look like "dish-26". The loader adds dishes in printed-menu order, so the number is the menu order. */
function menuOrder(dish: Dish): number {
  const n = parseInt((dish.id ?? '').replace(/\D/g, ''), 10);
  return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
}

export default function MenuPage() {
  const { isAdmin } = useAuth();
  const { items, total, totalItems } = useCart();
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [isNewCategory, setIsNewCategory] = useState(false);

  const loadDishes = useCallback(() => {
    setLoading(true);
    setError('');
    getAllDishes()
      .then(setDishes)
      .catch(() => setError('The menu could not be loaded'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadDishes(); }, [loadDishes]);

  const sortedDishes = useMemo(() => [...dishes].sort((a, b) => menuOrder(a) - menuOrder(b)), [dishes]);

  // Categories follow the printed menu: the category whose first dish comes first is listed first.
  const grouped = useMemo(() => {
    const map = new Map<string, Dish[]>();
    for (const dish of sortedDishes) {
      if (!dish.category) continue;
      map.set(dish.category, [...(map.get(dish.category) ?? []), dish]);
    }
    return map;
  }, [sortedDishes]);

  const categories = Array.from(grouped.keys());
  const visible = activeCategory === 'All' ? categories : categories.filter((c) => c === activeCategory);

  const selectCategory = (category: string) => {
    setActiveCategory(category);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingDish(null);
    setIsNewCategory(false);
    setForm(emptyForm);
    setFormError('');
  };

  const openAdd = () => {
    setEditingDish(null);
    setIsNewCategory(false);
    setForm(emptyForm);
    setFormError('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEdit = (dish: Dish) => {
    setEditingDish(dish);
    setIsNewCategory(false);
    setForm({
      name: dish.name,
      description: dish.description === PLACEHOLDER_DESCRIPTION ? '' : dish.description,
      price: dish.price.toString(),
      category: dish.category,
      imageUrl: dish.imageUrl || '',
    });
    setFormError('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(form.price);
    if (!Number.isFinite(price) || price <= 0) {
      setFormError('Enter a price greater than 0');
      return;
    }
    const body: Dish = {
      name: form.name.trim(),
      description: form.description.trim(),
      price,
      category: form.category.trim(),
      imageUrl: form.imageUrl.trim(),
    };
    setSaving(true);
    setFormError('');
    try {
      if (editingDish?.id) {
        await updateDish(editingDish.id, body);
      } else {
        await createDish(body);
      }
      closeForm();
      loadDishes();
    } catch {
      setFormError('The dish could not be saved');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this dish?')) return;
    setActionError('');
    try {
      await deleteDish(id);
      loadDishes();
    } catch {
      setActionError('The dish could not be deleted');
    }
  };

  return (
    <div className="pt-16">

      {/* HEADER */}
      <PageHeader title="Menu" subtitle="Tandoor, curries, biryani, chaat and more. Order online for pickup" tone="chili">
        {isAdmin && (
          <button onClick={openAdd} className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-saffron px-4 text-[15px] font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-[#e6a022]">
            <Plus {...iconProps} /> Add dish
          </button>
        )}
      </PageHeader>
      <div className="h-10" />

      {/* ADMIN FORM */}
      {isAdmin && showForm && (
        <div className="mx-auto mb-10 max-w-7xl px-6">
          <form onSubmit={handleSubmit} className="grid gap-4 rounded-panel border border-line bg-card p-6 sm:grid-cols-2">
            <h2 className="text-base font-medium text-ink sm:col-span-2">{editingDish ? 'Edit dish' : 'Add dish'}</h2>
            <label className="text-xs text-ink-2">
              Name
              <input className={`${fieldClass} mt-1`} value={form.name} required
                onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="text-xs text-ink-2">
              Price
              <input className={`${fieldClass} mt-1 tabular-nums`} type="number" step="0.01" min="0.01" value={form.price} required
                onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </label>
            <label className="text-xs text-ink-2">
              Category
              <select className={`${fieldClass} mt-1`} value={isNewCategory ? '__new__' : form.category}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    setIsNewCategory(true);
                    setForm({ ...form, category: '' });
                  } else {
                    setIsNewCategory(false);
                    setForm({ ...form, category: e.target.value });
                  }
                }}>
                <option value="">Select a category</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__new__">New category</option>
              </select>
            </label>
            {isNewCategory ? (
              <label className="text-xs text-ink-2">
                New category name
                <input className={`${fieldClass} mt-1`} value={form.category} required autoFocus
                  onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </label>
            ) : (
              <label className="text-xs text-ink-2">
                Image URL
                <input className={`${fieldClass} mt-1`} value={form.imageUrl} placeholder="Optional"
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
              </label>
            )}
            {isNewCategory && (
              <label className="text-xs text-ink-2 sm:col-span-2">
                Image URL
                <input className={`${fieldClass} mt-1`} value={form.imageUrl} placeholder="Optional"
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
              </label>
            )}
            <label className="text-xs text-ink-2 sm:col-span-2">
              Description
              <textarea className={`${fieldClass} mt-1 h-24 py-2`} value={form.description} required
                onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
            {formError && <p role="alert" className="text-[13px] text-negative sm:col-span-2">{formError}</p>}
            <div className="flex gap-3 sm:col-span-2">
              <button type="submit" disabled={saving} className={primaryButton}>
                {saving ? 'Saving' : editingDish ? 'Update dish' : 'Add dish'}
              </button>
              <button type="button" onClick={closeForm} className={secondaryButton}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* CATEGORY TABS, SMALL SCREENS */}
      <div className="sticky top-16 z-40 border-y border-line bg-page lg:hidden">
        <div className="flex gap-1 overflow-x-auto px-6 py-2">
          {['All', ...categories].map((cat) => (
            <button key={cat} onClick={() => selectCategory(cat)} aria-pressed={activeCategory === cat}
              className={`h-9 shrink-0 whitespace-nowrap rounded-control px-3 text-sm transition-colors duration-150 ease-[var(--ease-out)] ${
                activeCategory === cat ? 'bg-ink font-medium text-page' : 'text-ink-2 hover:bg-raised'
              }`}>
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* BODY */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 pb-24 pt-8 lg:grid-cols-[220px_minmax(0,1fr)_300px]">

        {/* Category index, large screens */}
        <aside className="hidden lg:block">
          <nav aria-label="Menu categories" className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
            {['All', ...categories].map((cat) => (
              <button key={cat} onClick={() => selectCategory(cat)} aria-pressed={activeCategory === cat}
                className={`flex h-9 w-full items-center justify-between gap-2 rounded-control px-3 text-left text-sm transition-colors duration-150 ease-[var(--ease-out)] ${
                  activeCategory === cat ? 'bg-raised font-medium text-ink' : 'text-ink-2 hover:bg-raised'
                }`}>
                <span className="truncate">{cat}</span>
                <span className="font-mono text-xs tabular-nums text-ink-3">
                  {cat === 'All' ? dishes.length : grouped.get(cat)?.length}
                </span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Dishes */}
        <div className="min-w-0">
          {loading && <p className="py-16 text-ink-3">Loading menu</p>}

          {error && (
            <div className="py-16">
              <p className="text-base text-negative">{error}</p>
              <button onClick={loadDishes} className={`${secondaryButton} mt-4`}>Try again</button>
            </div>
          )}

          {actionError && <p role="alert" className="mb-6 text-[13px] text-negative">{actionError}</p>}

          {!loading && !error && visible.length === 0 && (
            <div className="py-16">
              <h2 className="text-lg font-medium text-ink">No dishes here yet</h2>
              <p className="mt-1 text-ink-2">New dishes are added regularly</p>
            </div>
          )}

          {!loading && !error && (
            <div className="space-y-14">
              {visible.map((category) => {
                const list = grouped.get(category) ?? [];
                return (
                  <section key={category} aria-labelledby={`cat-${category}`}>
                    <div className="mb-2 flex items-baseline gap-3">
                      <h2 id={`cat-${category}`} className="font-display text-3xl tracking-[-0.02em] text-ink">{category}</h2>
                      <span className="text-sm text-ink-3">{list.length} {list.length === 1 ? 'dish' : 'dishes'}</span>
                    </div>
                    <ul className="border-t border-line">
                      {list.map((dish) => (
                        <DishRow key={dish.id ?? dish.name} dish={dish} isAdmin={isAdmin} onEdit={handleEdit} onDelete={handleDelete} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* Order ticket, large screens */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-card border border-line bg-card p-5">
            <div className="flex items-center justify-between font-mono text-xs text-ink-3">
              <span>Your order</span>
              <span className="tabular-nums">{totalItems} {totalItems === 1 ? 'item' : 'items'}</span>
            </div>
            <div className="my-4 border-t border-dashed border-ink/20" />
            {items.length === 0 ? (
              <p className="text-sm text-ink-3">Nothing added yet</p>
            ) : (
              <>
                <ul className="max-h-[40vh] space-y-2 overflow-y-auto text-[13px]">
                  {items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3">
                      <span className="text-ink">{item.name} <span className="text-ink-3">x {item.quantity}</span></span>
                      <span className="tabular-nums text-ink-2">{money(item.price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <div className="my-4 border-t border-dashed border-ink/20" />
                <div className="mb-4 flex justify-between text-[15px] font-medium text-ink">
                  <span>Total</span>
                  <span className="tabular-nums">{money(total)}</span>
                </div>
                <Link href="/order" className={`${primaryButton} h-11 w-full`}>Review order</Link>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Order bar, small screens */}
      {totalItems > 0 && (
        <>
          <div className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-between border-t border-line bg-page px-6 py-3 lg:hidden">
            <div>
              <p className="text-sm font-medium text-ink">{totalItems} {totalItems === 1 ? 'item' : 'items'}</p>
              <p className="text-[13px] tabular-nums text-ink-2">{money(total)}</p>
            </div>
            <Link href="/order" className={primaryButton}>Review order</Link>
          </div>
          <div className="h-20 lg:hidden" />
        </>
      )}
    </div>
  );
}

function DishRow({ dish, isAdmin, onEdit, onDelete }: {
  dish: Dish;
  isAdmin: boolean;
  onEdit: (dish: Dish) => void;
  onDelete: (id: string) => void;
}) {
  const { items, addItem, updateQuantity } = useCart();
  const id = dish.id;
  const cartItem = id ? items.find((i) => i.id === id) : undefined;
  const hasDescription = dish.description && dish.description !== PLACEHOLDER_DESCRIPTION;
  const hasImage = dish.imageUrl && dish.imageUrl.trim() !== '';

  return (
    <li className="flex items-start gap-4 border-b border-line py-5">
      {hasImage && <img src={dish.imageUrl} alt="" className="h-[72px] w-[72px] shrink-0 rounded-control object-cover" />}

      <div className="min-w-0 flex-1">
        <h3 className="text-base font-medium leading-6 text-ink">{dish.name}</h3>
        {hasDescription && <p className="mt-1 line-clamp-2 text-sm leading-5 text-ink-2">{dish.description}</p>}
        {isAdmin && id && (
          <div className="mt-2 flex gap-4">
            <button onClick={() => onEdit(dish)} className={textButton}>Edit</button>
            <button onClick={() => onDelete(id)} className={textButton}>Delete</button>
          </div>
        )}
      </div>

      <p className="w-16 shrink-0 text-right text-[15px] font-medium tabular-nums text-ink">{money(dish.price)}</p>

      <div className="flex w-[116px] shrink-0 justify-end">
        {!cartItem ? (
          <button
            disabled={!id}
            onClick={() => id && addItem({ id, name: dish.name, price: dish.price, category: dish.category })}
            aria-label={`Add ${dish.name}`}
            className="inline-flex h-9 items-center gap-1 rounded-control border border-line bg-card px-4 text-sm font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised disabled:opacity-50">
            Add
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <button onClick={() => updateQuantity(cartItem.id, cartItem.quantity - 1)} aria-label={`Remove one ${dish.name}`} className={stepButton}>
              <Minus {...iconProps} />
            </button>
            <span className="w-6 text-center text-sm tabular-nums text-ink" aria-label={`${cartItem.quantity} in order`}>{cartItem.quantity}</span>
            <button onClick={() => updateQuantity(cartItem.id, cartItem.quantity + 1)} aria-label={`Add one more ${dish.name}`} className={stepButton}>
              <Plus {...iconProps} />
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
