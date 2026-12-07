'use client';
import { useState } from 'react';
import emailjs from '@emailjs/browser';
import Link from 'next/link';
import { Phone, Mail, MapPin, Instagram, Facebook, CheckCircle } from 'lucide-react';

const PAGES = [
    { href: '/', label: 'Home' },
    { href: '/menu', label: 'Menu' },
    { href: '/order', label: 'Order online' },
    { href: '/catering', label: 'Catering' },
    { href: '/contact', label: 'Contact' },
];

const iconProps = { size: 16, strokeWidth: 1.5 } as const;
const footerLink = 'transition-colors duration-150 ease-[var(--ease-out)] hover:text-cream';

export default function Footer() {
    const [email, setEmail] = useState('');
    const [subscribed, setSubscribed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const getEmailJsErrorText = (err: unknown): string => {
        const emailJsError = err as { status?: number; text?: string; message?: string };
        if (emailJsError?.text) return emailJsError.text;
        if (emailJsError?.message) return emailJsError.message;
        return 'Unknown EmailJS error';
    };

    const handleSubscribe = async () => {
        if (!email || !email.includes('@')) {
            setError('Enter a valid email address');
            return;
        }
        setError('');
        setLoading(true);

        try {
            // 1. Notify admin (optional)
            const adminTemplateId = process.env.NEXT_PUBLIC_EMAILJS_ADMIN_TEMPLATE_ID;
            if (adminTemplateId) {
                try {
                    await emailjs.send(
                        process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID!,
                        adminTemplateId,
                        {
                            subscriber_email: email,
                            date: new Date().toLocaleDateString(),
                        },
                        process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY!
                    );
                } catch (err: unknown) {
                    const errorText = getEmailJsErrorText(err);
                    console.error('EmailJS admin template failed:', adminTemplateId);
                    console.error('EmailJS admin error:', errorText);
                }
            }

            // 2. Send welcome email to subscriber
            try {
                await emailjs.send(
                    process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID!,
                    process.env.NEXT_PUBLIC_EMAILJS_WELCOME_TEMPLATE_ID!,
                    {
                        subscriber_email: email,
                    },
                    process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY!
                );
            } catch (err: unknown) {
                const errorText = getEmailJsErrorText(err);
                console.error('EmailJS welcome template failed:', process.env.NEXT_PUBLIC_EMAILJS_WELCOME_TEMPLATE_ID);
                console.error('EmailJS welcome error:', errorText);
                setError(`Could not send the welcome email: ${errorText}`);
                return;
            }

            setSubscribed(true);
            setEmail('');
        } catch (err: unknown) {
            const error = err as { status?: number; text?: string; message?: string };
            console.error('EmailJS error status:', error?.status);
            console.error('EmailJS error text:', error?.text);
            console.error('EmailJS error message:', error?.message);
            setError('Something went wrong, try again');
        } finally {
            setLoading(false);
        }
    };

    return (
        <footer className="relative overflow-hidden bg-char pt-16 text-cream/70">
            <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 md:grid-cols-3">

                {/* Brand */}
                <div>
                    <div className="mb-4 flex items-center gap-3">
                        <img src="/images/logo/srt-logo-dark.svg" alt="" className="h-10 w-auto" />
                        <span className="text-[17px] font-medium text-cream">Spice Road Truck</span>
                    </div>
                    <p className="mb-4 max-w-sm text-sm leading-relaxed">
                        Indo-American street food from a truck in Atlanta, Georgia.
                    </p>
                    <div className="mb-8 flex gap-4">
                        <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className={footerLink}>
                            <Facebook size={18} strokeWidth={1.5} />
                        </a>
                        <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className={footerLink}>
                            <Instagram size={18} strokeWidth={1.5} />
                        </a>
                    </div>

                    {/* Newsletter */}
                    <p className="mb-2 text-sm font-medium text-cream">Newsletter</p>
                    {subscribed ? (
                        <div role="status" className="flex items-center gap-2 text-sm text-saffron">
                            <CheckCircle {...iconProps} />
                            <span>You are subscribed</span>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            <div className="flex gap-2">
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => { setEmail(e.target.value); setError(''); }}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSubscribe()}
                                    placeholder="Email address"
                                    aria-label="Email address"
                                    className="h-10 min-w-0 flex-1 rounded-control border border-cream/20 bg-cream/10 px-3 text-sm text-cream placeholder:text-cream/50 focus:border-saffron focus:outline-none"
                                />
                                <button
                                    onClick={handleSubscribe}
                                    disabled={loading}
                                    className="flex h-10 min-w-[96px] items-center justify-center rounded-control bg-saffron px-4 text-sm font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-[#e6a022] disabled:opacity-60"
                                >
                                    {loading ? (
                                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink border-t-transparent" />
                                    ) : (
                                        'Subscribe'
                                    )}
                                </button>
                            </div>
                            {error && <p role="alert" className="text-xs text-saffron">{error}</p>}
                        </div>
                    )}
                </div>

                {/* Pages */}
                <div>
                    <h3 className="mb-4 text-sm font-medium text-cream">Pages</h3>
                    <ul className="space-y-2 text-sm">
                        {PAGES.map((link) => (
                            <li key={link.href}>
                                <Link href={link.href} className={footerLink}>{link.label}</Link>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Contact */}
                <div>
                    <h3 className="mb-4 text-sm font-medium text-cream">Contact</h3>
                    <ul className="space-y-3 text-sm">
                        <li className="flex items-start gap-2">
                            <MapPin {...iconProps} className="mt-0.5 shrink-0 text-cream/50" />
                            <span>Atlanta, GA</span>
                        </li>
                        <li className="flex items-center gap-2">
                            <Phone {...iconProps} className="shrink-0 text-cream/50" />
                            <a href="tel:+14699331897" className={`${footerLink} tabular-nums`}>+1 469-933-1897</a>
                        </li>
                        <li className="flex items-center gap-2">
                            <Mail {...iconProps} className="shrink-0 text-cream/50" />
                            <a href="mailto:contact@spiceroadtruck.com" className={footerLink}>contact@spiceroadtruck.com</a>
                        </li>
                    </ul>
                </div>

            </div>

            <div className="mx-auto mt-12 max-w-7xl border-t border-cream/15 px-6 pt-6 text-xs text-cream/50">
                <p suppressHydrationWarning>© {new Date().getFullYear()} Spice Road Truck</p>
            </div>
            <p className="pointer-events-none mt-2 pb-4 select-none whitespace-nowrap text-center font-display text-[9.5vw] leading-[0.9] tracking-[-0.02em] text-cream/[0.07]" aria-hidden="true">
                Spice Road Truck
            </p>
        </footer>
    );
}
