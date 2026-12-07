'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Check, KeyRound, LayoutDashboard, LogOut, Menu, TriangleAlert, X } from 'lucide-react';
import { useAuth } from '@/lib/authContext';

const LINKS = [
    { href: '/', label: 'Home' },
    { href: '/menu', label: 'Menu' },
    { href: '/catering', label: 'Catering' },
    { href: '/contact', label: 'Contact' },
];

const MIN_PASSWORD_LENGTH = 8;

const iconProps = { size: 16, strokeWidth: 1.5 } as const;

const linkClass = (active: boolean) =>
    `px-3 h-9 inline-flex items-center rounded-control text-[15px] font-medium transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised ${
        active ? 'text-ink' : 'text-ink-2 hover:text-ink'
    }`;

const menuItemClass =
    'flex w-full h-9 items-center gap-2 rounded-control px-3 text-sm text-ink text-left transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';

const inputClass =
    'w-full h-10 rounded-control border border-line bg-page px-3 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';

function getInitials(name: string): string {
    if (!name) return 'A';
    if (name.includes('@')) return name[0].toUpperCase();
    return name.split(' ').map((part) => part[0]).join('').toUpperCase().slice(0, 2);
}

export default function Navbar() {
    const [isOpen, setIsOpen] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' });
    const [pwError, setPwError] = useState('');
    const [pwSuccess, setPwSuccess] = useState('');
    const [pwLoading, setPwLoading] = useState(false);
    const { isAdmin, logout, userName } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = async () => {
        setDropdownOpen(false);
        setIsOpen(false);
        await logout();
        router.push('/');
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setPwError('');
        setPwSuccess('');

        if (pwForm.newPw !== pwForm.confirm) {
            setPwError('New passwords do not match');
            return;
        }
        if (pwForm.newPw.length < MIN_PASSWORD_LENGTH) {
            setPwError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
            return;
        }

        setPwLoading(true);
        try {
            const { updatePassword } = await import('aws-amplify/auth');
            await updatePassword({ oldPassword: pwForm.current, newPassword: pwForm.newPw });
            setPwSuccess('Password updated');
            setPwForm({ current: '', newPw: '', confirm: '' });
            setTimeout(() => {
                setShowPasswordModal(false);
                setPwSuccess('');
            }, 2000);
        } catch (err: unknown) {
            setPwError(err instanceof Error && err.message ? err.message : 'Could not update the password');
        } finally {
            setPwLoading(false);
        }
    };

    const displayName = userName.includes('@') ? userName.split('@')[0] : userName;

    return (
        <nav className="fixed inset-x-0 top-0 z-50 border-b border-line bg-page">
            <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
                <Link href="/" className="flex items-center gap-3">
                    <img src="/images/logo/srt-logo-dark.svg" alt="" className="h-10 w-auto" />
                    <span className="hidden text-[17px] font-medium text-ink sm:block">Spice Road Truck</span>
                </Link>

                {/* Desktop */}
                <div className="hidden items-center gap-1 md:flex">
                    {LINKS.map((link) => (
                        <Link key={link.href} href={link.href} aria-current={pathname === link.href ? 'page' : undefined}
                            className={linkClass(pathname === link.href)}>
                            {link.label}
                        </Link>
                    ))}

                    <Link href="/order"
                        className="ml-3 inline-flex h-9 items-center rounded-control bg-accent px-4 text-[15px] font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong">
                        Order online
                    </Link>

                    {isAdmin ? (
                        <div ref={dropdownRef} className="relative ml-2">
                            <button
                                onClick={() => setDropdownOpen(!dropdownOpen)}
                                aria-label="Account menu"
                                aria-expanded={dropdownOpen}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-raised text-xs font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-card">
                                {getInitials(userName)}
                            </button>

                            {dropdownOpen && (
                                <div className="absolute right-0 top-11 z-[100] min-w-[200px] rounded-card border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.06)]">
                                    <div className="mb-1 border-b border-line px-3 py-2">
                                        <div className="text-[13px] font-medium text-ink">{displayName}</div>
                                        <div className="text-xs text-ink-3">Administrator</div>
                                    </div>

                                    <Link href="/admin/dashboard" onClick={() => setDropdownOpen(false)} className={menuItemClass}>
                                        <LayoutDashboard {...iconProps} className="text-ink-2" /> Dashboard
                                    </Link>
                                    <button onClick={() => { setDropdownOpen(false); setShowPasswordModal(true); }} className={menuItemClass}>
                                        <KeyRound {...iconProps} className="text-ink-2" /> Change password
                                    </button>
                                    <button onClick={handleLogout} className={menuItemClass}>
                                        <LogOut {...iconProps} className="text-ink-2" /> Log out
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <Link href="/admin" className="ml-1 inline-flex h-9 items-center px-3 text-sm text-ink-3 transition-colors duration-150 ease-[var(--ease-out)] hover:text-ink">
                            Admin
                        </Link>
                    )}
                </div>

                <button className="flex h-9 w-9 items-center justify-center rounded-control text-ink hover:bg-raised md:hidden"
                    onClick={() => setIsOpen(!isOpen)} aria-label={isOpen ? 'Close menu' : 'Open menu'} aria-expanded={isOpen}>
                    {isOpen ? <X size={20} strokeWidth={1.5} /> : <Menu size={20} strokeWidth={1.5} />}
                </button>
            </div>

            {/* Mobile menu */}
            {isOpen && (
                <div className="flex flex-col gap-1 border-t border-line bg-page px-6 py-4 md:hidden">
                    {LINKS.map((link) => (
                        <Link key={link.href} href={link.href} onClick={() => setIsOpen(false)}
                            aria-current={pathname === link.href ? 'page' : undefined}
                            className={`${linkClass(pathname === link.href)} h-11 px-0`}>
                            {link.label}
                        </Link>
                    ))}
                    <Link href="/order" onClick={() => setIsOpen(false)}
                        className="mt-2 inline-flex h-11 items-center justify-center rounded-control bg-accent text-[15px] font-medium text-white hover:bg-accent-strong">
                        Order online
                    </Link>
                    {isAdmin ? (
                        <>
                            <Link href="/admin/dashboard" onClick={() => setIsOpen(false)} className="mt-2 flex h-11 items-center gap-2 text-[15px] text-ink-2">
                                <LayoutDashboard {...iconProps} /> Dashboard
                            </Link>
                            <button onClick={handleLogout} className="flex h-11 items-center gap-2 text-left text-[15px] text-ink-2">
                                <LogOut {...iconProps} /> Log out
                            </button>
                        </>
                    ) : (
                        <Link href="/admin" onClick={() => setIsOpen(false)} className="mt-2 flex h-11 items-center text-sm text-ink-3">
                            Admin
                        </Link>
                    )}
                </div>
            )}

            {/* Change password */}
            {showPasswordModal && (
                <div onClick={() => setShowPasswordModal(false)}
                    className="fixed inset-0 z-[200] flex items-center justify-center bg-ink/40 p-4">
                    <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="pw-title"
                        className="w-full max-w-[400px] rounded-panel border border-line bg-card p-6">
                        <div className="mb-6 flex items-center justify-between">
                            <h2 id="pw-title" className="text-lg font-medium text-ink">Change password</h2>
                            <button onClick={() => setShowPasswordModal(false)} aria-label="Close"
                                className="flex h-8 w-8 items-center justify-center rounded-control text-ink-3 hover:bg-raised hover:text-ink">
                                <X size={16} strokeWidth={1.5} />
                            </button>
                        </div>

                        <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
                            <div>
                                <label htmlFor="pw-current" className="mb-1 block text-xs text-ink-2">Current password</label>
                                <input id="pw-current" type="password" autoComplete="current-password" required className={inputClass}
                                    value={pwForm.current} onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })} />
                            </div>
                            <div>
                                <label htmlFor="pw-new" className="mb-1 block text-xs text-ink-2">New password</label>
                                <input id="pw-new" type="password" autoComplete="new-password" required className={inputClass}
                                    placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                                    value={pwForm.newPw} onChange={(e) => setPwForm({ ...pwForm, newPw: e.target.value })} />
                            </div>
                            <div>
                                <label htmlFor="pw-confirm" className="mb-1 block text-xs text-ink-2">Confirm new password</label>
                                <input id="pw-confirm" type="password" autoComplete="new-password" required className={inputClass}
                                    value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} />
                            </div>

                            {pwError && (
                                <div role="alert" className="flex items-start gap-2 rounded-control border border-negative/30 bg-negative/5 px-3 py-2 text-[13px] text-negative">
                                    <TriangleAlert size={16} strokeWidth={1.5} className="mt-px shrink-0" /> {pwError}
                                </div>
                            )}
                            {pwSuccess && (
                                <div role="status" className="flex items-start gap-2 rounded-control border border-positive/30 bg-positive/5 px-3 py-2 text-[13px] text-positive">
                                    <Check size={16} strokeWidth={1.5} className="mt-px shrink-0" /> {pwSuccess}
                                </div>
                            )}

                            <button type="submit" disabled={pwLoading}
                                className="mt-1 h-10 rounded-control bg-accent text-sm font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60">
                                {pwLoading ? 'Updating' : 'Update password'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </nav>
    );
}
