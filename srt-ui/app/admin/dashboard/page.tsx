'use client';

import { useEffect, useState } from 'react';
import { signOut, fetchAuthSession } from 'aws-amplify/auth';
import '../../../lib/auth';
import { useRouter } from 'next/navigation';
import { Plus, Printer, RefreshCw, X } from 'lucide-react';

interface Dish {
    id: string;
    name: string;
    description: string;
    price: number;
    category: string;
    imageUrl: string;
}

interface OrderItem {
    id: string;
    name: string;
    price: number;
    quantity: number;
}

interface Order {
    pk: string;
    sk: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    cardLast4?: string | null;
    paymentStatus?: string | null;
    items: OrderItem[];
    subtotal: number;
    tax: number;
    grandTotal: number;
    orderDate: string;
    orderTime: string;
    status: string;
}

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.spiceroadtruck.com';

const emptyForm = { name: '', description: '', price: '', category: '', imageUrl: '' };

// Attaches the Cognito ID token (carries the cognito:groups claim the API authorizes on).
const authFetch = async (url: string, init: RequestInit = {}) => {
    const session = await fetchAuthSession();
    const idToken = session.tokens?.idToken?.toString();
    if (!idToken) throw new Error('Not signed in');
    return fetch(url, {
        ...init,
        headers: { ...(init.headers || {}), Authorization: `Bearer ${idToken}` },
    });
};

/** Turns an HTTP error answer into an exception, so a rejected change is never shown as saved. */
const ensureOk = (res: Response): Response => {
    if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
    return res;
};

/** Dish ids look like "dish-26", and the number is the printed-menu order. */
const dishOrder = (dish: Dish): number => {
    const n = parseInt((dish.id ?? '').replace(/\D/g, ''), 10);
    return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
};

const STATUS_DOT: Record<string, string> = {
    NEW: 'bg-accent',
    HELD: 'bg-ink-3',
    PREPARING: 'bg-[#b45309]',
    READY: 'bg-positive',
    COMPLETED: 'bg-ink-3',
    CANCELLED: 'bg-negative',
};

const STATUS_LABEL: Record<string, string> = {
    NEW: 'New',
    HELD: 'Held',
    PREPARING: 'Preparing',
    READY: 'Ready',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
};

const iconProps = { size: 16, strokeWidth: 1.5 } as const;
const money = (value: number) => `$${value.toFixed(2)}`;

const fieldClass =
    'h-10 w-full rounded-control border border-line bg-page px-3 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';
const primaryButton =
    'inline-flex h-10 items-center justify-center gap-2 rounded-control bg-accent px-5 text-sm font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:opacity-60';
const secondaryButton =
    'inline-flex h-10 items-center justify-center gap-2 rounded-control border border-line bg-card px-4 text-sm font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';
const smallButton =
    'inline-flex h-8 items-center rounded-control border border-line bg-card px-3 text-[13px] text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';
const thClass = 'px-4 py-3 text-left text-xs font-medium text-ink-3';
const tdClass = 'px-4 py-3 text-sm';

function StatusLabel({ status }: { status: string }) {
    return (
        <span className="inline-flex items-center gap-2 text-[13px] text-ink">
            <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status] ?? 'bg-ink-3'}`} />
            {STATUS_LABEL[status] ?? status}
        </span>
    );
}

const paymentLabel = (order: Order): string | null =>
    order.paymentStatus === 'PAID' ? 'Paid' : order.paymentStatus === 'UNPAID' ? 'Unpaid, due at pickup' : null;

/** The receipt keeps inline styles on purpose: it is copied into a print window that has no site stylesheet. */
function OrderModal({ order, onClose }: { order: Order; onClose: () => void }) {
    const handlePrint = () => {
        const printContent = document.getElementById('print-receipt');
        if (!printContent) return;
        const win = window.open('', '_blank');
        if (!win) return;
        win.document.write(`
            <html>
            <head>
                <title>Receipt ${order.orderNumber}</title>
                <style>body { font-family: 'Courier New', monospace; width: 300px; margin: 0 auto; padding: 20px; }</style>
            </head>
            <body>${printContent.innerHTML}</body>
            </html>
        `);
        win.document.close();
        win.print();
        win.close();
    };

    const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#333', padding: '3px 0' };
    const rule = <hr style={{ border: 'none', borderTop: '1px dashed #bbb', margin: '12px 0' }} />;
    const payment = paymentLabel(order);

    return (
        <div onClick={onClose} className="fixed inset-0 z-[1000] flex items-center justify-center bg-ink/50 p-4">
            <div onClick={(e) => e.stopPropagation()} className="max-h-[90vh] overflow-y-auto">
                <div className="mb-2 flex justify-end">
                    <button onClick={onClose} className={`${secondaryButton} h-9`}>
                        <X {...iconProps} /> Close
                    </button>
                </div>

                <div id="print-receipt" style={{ background: '#fff', width: '320px', fontFamily: "'Courier New', monospace", padding: '24px 20px', color: '#111' }}>
                    <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                        <div style={{ fontSize: '18px', fontWeight: 700 }}>SPICE ROAD TRUCK</div>
                        <div style={{ fontSize: '11px', color: '#555', marginTop: '2px' }}>Atlanta, GA</div>
                    </div>
                    {rule}
                    <div style={row}><span>Order</span><span style={{ fontWeight: 700 }}>{order.orderNumber}</span></div>
                    <div style={row}><span>Date</span><span>{order.orderDate}</span></div>
                    <div style={row}><span>Time</span><span>{order.orderTime}</span></div>
                    <div style={row}><span>Customer</span><span>{order.customerName}</span></div>
                    {rule}
                    {order.items?.map((item, i) => (
                        <div key={i} style={{ ...row, padding: '4px 0' }}>
                            <span>{item.name} x{item.quantity}</span>
                            <span>{money(item.price * item.quantity)}</span>
                        </div>
                    ))}
                    {rule}
                    <div style={row}><span>Subtotal</span><span>{money(order.subtotal ?? 0)}</span></div>
                    <div style={row}><span>Tax</span><span>{money(order.tax ?? 0)}</span></div>
                    <div style={{ ...row, fontSize: '15px', fontWeight: 700, color: '#111', padding: '8px 0 0' }}>
                        <span>Total</span><span>{money(order.grandTotal ?? 0)}</span>
                    </div>
                    {rule}
                    {payment && <div style={row}><span>Payment</span><span>{payment}</span></div>}
                    {order.cardLast4 && <div style={row}><span>Card</span><span>···· {order.cardLast4}</span></div>}
                    <div style={row}><span>Order status</span><span style={{ fontWeight: 700 }}>{STATUS_LABEL[order.status] ?? order.status}</span></div>
                    <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '11px', color: '#555' }}>
                        Thank you<br />spiceroadtruck.com
                    </div>
                </div>

                <button onClick={handlePrint} className={`${primaryButton} mt-3 w-[320px]`}>
                    <Printer {...iconProps} /> Print receipt
                </button>
            </div>
        </div>
    );
}

export default function AdminDashboard() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'dishes' | 'orders'>('dishes');
    const [authChecked, setAuthChecked] = useState(false);

    // Dishes state
    const [dishes, setDishes] = useState<Dish[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [editingDish, setEditingDish] = useState<Dish | null>(null);
    const [isNewCategory, setIsNewCategory] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [uniqueCategories, setUniqueCategories] = useState<string[]>([]);

    // Orders state
    const [orders, setOrders] = useState<Order[]>([]);
    const [ordersLoading, setOrdersLoading] = useState(false);
    const [filterName, setFilterName] = useState('');
    const [filterCard, setFilterCard] = useState('');
    const [filterDate, setFilterDate] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [filterDateFrom, setFilterDateFrom] = useState('');
    const [filterDateTo, setFilterDateTo] = useState('');

    const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

    useEffect(() => {
        checkAuthAndLoad();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const checkAuthAndLoad = async () => {
        try {
            const session = await fetchAuthSession();
            if (!session.tokens) {
                router.push('/admin');
                return;
            }
            setAuthChecked(true);
            loadDishes();
            loadOrders();
        } catch {
            router.push('/admin');
        }
    };

    const loadDishes = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API}/srt/v1/dishes`);
            const data: unknown = await res.json();
            const list: Dish[] = Array.isArray(data) ? data : [];
            list.sort((a, b) => dishOrder(a) - dishOrder(b));
            setDishes(list);
            setUniqueCategories(Array.from(new Set(list.map((d) => d.category).filter(Boolean))));
        } catch {
            setError('Failed to load dishes');
        } finally {
            setLoading(false);
        }
    };

    const loadOrders = async () => {
        setOrdersLoading(true);
        try {
            const res = await authFetch(`${API}/srt/v1/orders`);
            const data = await res.json();
            const ordersList: Order[] = Array.isArray(data) ? data : [data];
            ordersList.sort((a, b) => (b.orderNumber ?? '').localeCompare(a.orderNumber ?? ''));
            setOrders(ordersList.filter((o) => o.orderNumber));
        } catch {
            setError('Failed to load orders');
        } finally {
            setOrdersLoading(false);
        }
    };

    const handleStatusUpdate = async (sk: string, status: string) => {
        try {
            ensureOk(await authFetch(`${API}/srt/v1/orders/${sk}/status`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status }),
            }));
            setOrders(orders.map((o) => (o.sk === sk ? { ...o, status } : o)));
        } catch {
            setError('Failed to update the order status');
        }
    };

    const handleLogout = async () => {
        await signOut();
        router.push('/admin');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const price = parseFloat(form.price);
        if (!Number.isFinite(price) || price <= 0) {
            setError('Enter a price greater than 0');
            return;
        }
        const body = { name: form.name.trim(), description: form.description.trim(), price, category: form.category.trim(), imageUrl: form.imageUrl.trim() };
        try {
            if (editingDish) {
                ensureOk(await authFetch(`${API}/srt/v1/dishes/${editingDish.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
            } else {
                ensureOk(await authFetch(`${API}/srt/v1/dishes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
            }
            setError('');
            handleCancel();
            loadDishes();
        } catch {
            setError('Failed to save the dish');
        }
    };

    const openAdd = () => {
        setEditingDish(null);
        setIsNewCategory(false);
        setForm(emptyForm);
        setShowForm(true);
    };

    const handleEdit = (dish: Dish) => {
        setEditingDish(dish);
        setIsNewCategory(false);
        setForm({ name: dish.name, description: dish.description, price: dish.price.toString(), category: dish.category, imageUrl: dish.imageUrl || '' });
        setShowForm(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this dish?')) return;
        try {
            ensureOk(await authFetch(`${API}/srt/v1/dishes/${id}`, { method: 'DELETE' }));
            loadDishes();
        } catch {
            setError('Failed to delete the dish');
        }
    };

    const handleCancel = () => {
        setShowForm(false);
        setEditingDish(null);
        setIsNewCategory(false);
        setForm(emptyForm);
    };

    // Filtered orders
    const filteredOrders = orders.filter((o) => {
        if (filterName && !o.customerName?.toLowerCase().includes(filterName.toLowerCase())) return false;
        if (filterCard && !o.cardLast4?.includes(filterCard)) return false;
        if (filterStatus && o.status !== filterStatus) return false;
        if (filterDate && o.orderDate !== filterDate) return false;
        if (filterDateFrom && o.orderDate < filterDateFrom) return false;
        if (filterDateTo && o.orderDate > filterDateTo) return false;
        return true;
    });

    // Stats
    const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
    const anyFilterActive = filterDate || filterDateFrom || filterDateTo || filterName || filterCard || filterStatus;
    const statsOrders = anyFilterActive ? filteredOrders : orders.filter((o) => o.orderDate === todayStr);
    const statsRevenue = statsOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const preparingCount = statsOrders.filter((o) => o.status === 'PREPARING').length;
    const readyCount = statsOrders.filter((o) => o.status === 'READY').length;
    const newCount = orders.filter((o) => o.status === 'NEW').length;

    const statsLabel = filterDate
        ? filterDate
        : (filterDateFrom && filterDateTo)
            ? `${filterDateFrom} to ${filterDateTo}`
            : filterDateFrom
                ? `From ${filterDateFrom}`
                : 'Today';

    if (!authChecked) {
        return (
            <div className="flex min-h-[calc(100svh-4rem)] items-center justify-center pt-16">
                <p className="text-sm text-ink-3">Checking access</p>
            </div>
        );
    }

    const stats = [
        { label: `${statsLabel} orders`, value: String(statsOrders.length) },
        { label: 'Preparing', value: String(preparingCount) },
        { label: 'Ready', value: String(readyCount) },
        { label: `${statsLabel} revenue`, value: money(statsRevenue) },
    ];

    return (
        <div className="pt-16">
            <div className="mx-auto max-w-[1440px] px-6 pb-24 pt-10">

                {/* Header */}
                <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <h1 className="font-display text-4xl tracking-[-0.02em] text-ink">Dashboard</h1>
                    <div className="flex gap-3">
                        {activeTab === 'dishes' && (
                            <button onClick={openAdd} className={primaryButton}><Plus {...iconProps} /> Add dish</button>
                        )}
                        {activeTab === 'orders' && (
                            <button onClick={loadOrders} className={secondaryButton}><RefreshCw {...iconProps} /> Refresh</button>
                        )}
                        <button onClick={handleLogout} className={secondaryButton}>Log out</button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="mb-8 flex border-b border-line" role="tablist">
                    {(['dishes', 'orders'] as const).map((tab) => (
                        <button key={tab} role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)}
                            className={`-mb-px flex h-11 items-center gap-2 border-b-2 px-5 text-sm transition-colors duration-150 ease-[var(--ease-out)] ${
                                activeTab === tab ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-3 hover:text-ink'
                            }`}>
                            {tab === 'dishes' ? 'Dishes' : 'Orders'}
                            {tab === 'orders' && newCount > 0 && (
                                <span className="font-mono text-xs tabular-nums text-accent">{newCount} new</span>
                            )}
                        </button>
                    ))}
                </div>

                {error && <p role="alert" className="mb-6 text-[13px] text-negative">{error}</p>}

                {/* DISHES TAB */}
                {activeTab === 'dishes' && (
                    <>
                        {showForm && (
                            <form onSubmit={handleSubmit} className="mb-8 grid gap-4 rounded-panel border border-line bg-card p-6 sm:grid-cols-2">
                                <h2 className="text-base font-medium text-ink sm:col-span-2">{editingDish ? 'Edit dish' : 'Add dish'}</h2>
                                <label className="text-xs text-ink-2">
                                    Name
                                    <input className={`${fieldClass} mt-1`} value={form.name} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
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
                                            if (e.target.value === '__new__') { setIsNewCategory(true); setForm({ ...form, category: '' }); }
                                            else { setIsNewCategory(false); setForm({ ...form, category: e.target.value }); }
                                        }}>
                                        <option value="">Select a category</option>
                                        {uniqueCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                                        <option value="__new__">New category</option>
                                    </select>
                                </label>
                                {isNewCategory ? (
                                    <label className="text-xs text-ink-2">
                                        New category name
                                        <input className={`${fieldClass} mt-1`} value={form.category} required autoFocus onChange={(e) => setForm({ ...form, category: e.target.value })} />
                                    </label>
                                ) : (
                                    <label className="text-xs text-ink-2">
                                        Image URL
                                        <input className={`${fieldClass} mt-1`} placeholder="Optional" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
                                    </label>
                                )}
                                {isNewCategory && (
                                    <label className="text-xs text-ink-2 sm:col-span-2">
                                        Image URL
                                        <input className={`${fieldClass} mt-1`} placeholder="Optional" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
                                    </label>
                                )}
                                <label className="text-xs text-ink-2 sm:col-span-2">
                                    Description
                                    <textarea className={`${fieldClass} mt-1 h-24 py-2`} value={form.description} required onChange={(e) => setForm({ ...form, description: e.target.value })} />
                                </label>
                                <div className="flex gap-3 sm:col-span-2">
                                    <button type="submit" className={primaryButton}>{editingDish ? 'Update dish' : 'Add dish'}</button>
                                    <button type="button" onClick={handleCancel} className={secondaryButton}>Cancel</button>
                                </div>
                            </form>
                        )}

                        {loading ? (
                            <p className="text-sm text-ink-3">Loading dishes</p>
                        ) : (
                            <div className="overflow-x-auto rounded-card border border-line bg-card">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="border-b border-line">
                                            <th className={thClass}>ID</th>
                                            <th className={thClass}>Name</th>
                                            <th className={thClass}>Category</th>
                                            <th className={`${thClass} text-right`}>Price</th>
                                            <th className={thClass}><span className="sr-only">Actions</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {dishes.map((dish) => (
                                            <tr key={dish.id} className="border-b border-line last:border-0">
                                                <td className={`${tdClass} font-mono text-xs text-ink-3`}>{dish.id}</td>
                                                <td className={`${tdClass} text-ink`}>{dish.name}</td>
                                                <td className={`${tdClass} text-ink-2`}>{dish.category}</td>
                                                <td className={`${tdClass} text-right tabular-nums text-ink`}>{money(dish.price)}</td>
                                                <td className={tdClass}>
                                                    <div className="flex justify-end gap-2">
                                                        <button onClick={() => handleEdit(dish)} className={smallButton}>Edit</button>
                                                        <button onClick={() => handleDelete(dish.id)} className={`${smallButton} text-negative`}>Delete</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}

                {/* ORDERS TAB */}
                {activeTab === 'orders' && (
                    <>
                        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                            {stats.map((stat) => (
                                <div key={stat.label} className="rounded-card border border-line bg-card p-5">
                                    <p className="text-3xl font-medium tabular-nums text-ink">{stat.value}</p>
                                    <p className="mt-1 text-[13px] text-ink-3">{stat.label}</p>
                                </div>
                            ))}
                        </div>

                        <div className="mb-6 flex flex-wrap items-end gap-3">
                            <label className="text-xs text-ink-2">
                                Name
                                <input className={`${fieldClass} mt-1 w-44`} value={filterName} onChange={(e) => setFilterName(e.target.value)} />
                            </label>
                            <label className="text-xs text-ink-2">
                                Card last 4
                                <input className={`${fieldClass} mt-1 w-28 tabular-nums`} value={filterCard} maxLength={4} onChange={(e) => setFilterCard(e.target.value)} />
                            </label>
                            <label className="text-xs text-ink-2">
                                Status
                                <select className={`${fieldClass} mt-1 w-36`} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                                    <option value="">All</option>
                                    <option value="NEW">New</option>
                                    <option value="PREPARING">Preparing</option>
                                    <option value="READY">Ready</option>
                                    <option value="COMPLETED">Completed</option>
                                </select>
                            </label>
                            <label className="text-xs text-ink-2">
                                Date
                                <input className={`${fieldClass} mt-1 w-40`} type="date" value={filterDate}
                                    onChange={(e) => { setFilterDate(e.target.value); setFilterDateFrom(''); setFilterDateTo(''); }} />
                            </label>
                            <label className="text-xs text-ink-2">
                                From
                                <input className={`${fieldClass} mt-1 w-40`} type="date" value={filterDateFrom}
                                    onChange={(e) => { setFilterDateFrom(e.target.value); setFilterDate(''); }} />
                            </label>
                            <label className="text-xs text-ink-2">
                                To
                                <input className={`${fieldClass} mt-1 w-40`} type="date" value={filterDateTo}
                                    onChange={(e) => { setFilterDateTo(e.target.value); setFilterDate(''); }} />
                            </label>
                            {anyFilterActive && (
                                <button
                                    onClick={() => { setFilterName(''); setFilterCard(''); setFilterDate(''); setFilterStatus(''); setFilterDateFrom(''); setFilterDateTo(''); }}
                                    className={secondaryButton}>
                                    Clear filters
                                </button>
                            )}
                        </div>

                        {ordersLoading ? (
                            <p className="text-sm text-ink-3">Loading orders</p>
                        ) : filteredOrders.length === 0 ? (
                            <p className="py-16 text-center text-ink-3">No orders found</p>
                        ) : (
                            <div className="overflow-x-auto rounded-card border border-line bg-card">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="border-b border-line">
                                            {['Order', 'Customer', 'Items', 'Total', 'Card', 'Placed', 'Status', ''].map((h, i) => (
                                                <th key={i} className={thClass}>{h || <span className="sr-only">Actions</span>}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredOrders.map((order) => (
                                            <tr key={order.sk} className="border-b border-line last:border-0">
                                                <td className={`${tdClass} font-mono font-medium tabular-nums text-ink`}>{order.orderNumber}</td>
                                                <td className={tdClass}>
                                                    <div className="text-ink">{order.customerName}</div>
                                                    <div className="text-xs text-ink-3">{order.customerEmail}</div>
                                                </td>
                                                <td className={`${tdClass} tabular-nums text-ink-2`}>{order.items?.length || 0}</td>
                                                <td className={`${tdClass} font-medium tabular-nums text-ink`}>{money(order.grandTotal || 0)}</td>
                                                <td className={`${tdClass} tabular-nums text-ink-3`}>{order.cardLast4 ? `···· ${order.cardLast4}` : ''}</td>
                                                <td className={`${tdClass} text-xs tabular-nums text-ink-2`}>
                                                    <div>{order.orderDate}</div>
                                                    <div className="text-ink-3">{order.orderTime}</div>
                                                </td>
                                                <td className={tdClass}><StatusLabel status={order.status} /></td>
                                                <td className={tdClass}>
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button onClick={() => setViewingOrder(order)} className={`${smallButton} whitespace-nowrap`}>View bill</button>
                                                        <select aria-label={`Status of ${order.orderNumber}`} value={order.status}
                                                            onChange={(e) => handleStatusUpdate(order.sk, e.target.value)}
                                                            className="h-8 rounded-control border border-line bg-card px-2 text-[13px] text-ink focus:border-accent focus:outline-none">
                                                            {!['NEW', 'PREPARING', 'READY', 'COMPLETED'].includes(order.status) && (
                                                                <option value={order.status} disabled>{STATUS_LABEL[order.status] ?? order.status}</option>
                                                            )}
                                                            <option value="NEW">New</option>
                                                            <option value="PREPARING">Preparing</option>
                                                            <option value="READY">Ready</option>
                                                            <option value="COMPLETED">Completed</option>
                                                        </select>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}

                {viewingOrder && <OrderModal order={viewingOrder} onClose={() => setViewingOrder(null)} />}
            </div>
        </div>
    );
}
