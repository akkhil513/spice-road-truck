'use client';
import { useState } from 'react';
import emailjs from '@emailjs/browser';
import PageHeader from '@/components/PageHeader';
import { Instagram, Facebook, Mail, MapPin, Phone, TriangleAlert } from 'lucide-react';

const SERVICE_ID = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID;
const PUBLIC_KEY = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY;
const CONTACT_TEMPLATE_ID = process.env.NEXT_PUBLIC_EMAILJS_CONTACT_TEMPLATE_ID;

/** The form is shown only when email sending is configured, so a message is never accepted and then dropped. */
const FORM_ENABLED = Boolean(SERVICE_ID && PUBLIC_KEY && CONTACT_TEMPLATE_ID);

const PHONE = '+1 469-933-1897';
const EMAIL = 'contact@spiceroadtruck.com';

const HOURS = [
  { day: 'Monday to Wednesday', hours: 'Closed' },
  { day: 'Thursday and Friday', hours: '11:00 AM - 7:00 PM' },
  { day: 'Saturday', hours: '10:00 AM - 9:00 PM' },
  { day: 'Sunday', hours: '1:00 PM - 6:00 PM' },
];

const iconProps = { size: 16, strokeWidth: 1.5 } as const;
const fieldClass =
  'h-11 w-full rounded-control border border-line bg-card px-3 text-[15px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none';
const linkClass = 'transition-colors duration-150 ease-[var(--ease-out)] hover:text-ink';
const secondaryButton =
  'inline-flex h-11 items-center justify-center rounded-control border border-line bg-card px-6 text-[15px] font-medium text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-raised';

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!FORM_ENABLED || status === 'sending') return;
    setStatus('sending');
    try {
      await emailjs.send(
        SERVICE_ID!,
        CONTACT_TEMPLATE_ID!,
        { from_name: form.name.trim(), reply_to: form.email.trim(), message: form.message.trim() },
        PUBLIC_KEY!,
      );
      setStatus('sent');
    } catch (err: unknown) {
      console.error('Contact form send failed:', err);
      setStatus('error');
    }
  };

  return (
    <div className="pt-16">
      <PageHeader title="Contact" subtitle="Questions, or an event to book? Write to us or call" tone="char" />
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-16">
        <div className="grid grid-cols-1 gap-16 lg:grid-cols-[1fr_1.1fr]">

          {/* Details */}
          <div>
            <ul className="space-y-4 text-[15px] text-ink-2">
              <li className="flex items-center gap-3">
                <MapPin {...iconProps} className="shrink-0 text-ink-3" /> Atlanta, GA
              </li>
              <li className="flex items-center gap-3">
                <Phone {...iconProps} className="shrink-0 text-ink-3" />
                <a href="tel:+14699331897" className={`${linkClass} tabular-nums`}>{PHONE}</a>
              </li>
              <li className="flex items-center gap-3">
                <Mail {...iconProps} className="shrink-0 text-ink-3" />
                <a href={`mailto:${EMAIL}`} className={linkClass}>{EMAIL}</a>
              </li>
            </ul>

            <div className="mt-6 flex gap-4 text-ink-2">
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className={linkClass}>
                <Facebook size={18} strokeWidth={1.5} />
              </a>
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className={linkClass}>
                <Instagram size={18} strokeWidth={1.5} />
              </a>
            </div>

            <h2 className="mb-2 mt-12 text-base font-medium text-ink">Hours</h2>
            <ul className="border-t border-line">
              {HOURS.map((row) => (
                <li key={row.day} className="flex justify-between gap-4 border-b border-line py-3 text-[15px]">
                  <span className="text-ink-2">{row.day}</span>
                  <span className={`tabular-nums ${row.hours === 'Closed' ? 'text-ink-3' : 'text-ink'}`}>{row.hours}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Message */}
          <div>
            {!FORM_ENABLED ? (
              <div className="rounded-card border border-line bg-card p-6">
                <h2 className="text-lg font-medium text-ink">Send us a message</h2>
                <p className="mt-2 text-[15px] text-ink-2">The fastest way to reach us is by email or phone</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a href={`mailto:${EMAIL}`} className={secondaryButton}>Email us</a>
                  <a href="tel:+14699331897" className={secondaryButton}>Call us</a>
                </div>
              </div>
            ) : status === 'sent' ? (
              <div className="rounded-card border border-line bg-card p-6" role="status">
                <h2 className="text-lg font-medium text-ink">Message sent</h2>
                <p className="mt-2 text-[15px] text-ink-2">We will reply to {form.email}</p>
                <button
                  onClick={() => { setStatus('idle'); setForm({ name: '', email: '', message: '' }); }}
                  className={`${secondaryButton} mt-6`}>
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5 rounded-card border border-line bg-card p-6">
                <h2 className="text-lg font-medium text-ink">Send us a message</h2>
                <label className="block text-sm text-ink-2">
                  Name
                  <input className={`${fieldClass} mt-1`} value={form.name} required maxLength={80} autoComplete="name"
                    onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </label>
                <label className="block text-sm text-ink-2">
                  Email
                  <input className={`${fieldClass} mt-1`} type="email" value={form.email} required autoComplete="email"
                    onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </label>
                <label className="block text-sm text-ink-2">
                  Message
                  <textarea className={`${fieldClass} mt-1 h-36 resize-none py-3`} value={form.message} required maxLength={2000}
                    onChange={(e) => setForm({ ...form, message: e.target.value })} />
                </label>

                {status === 'error' && (
                  <p role="alert" className="flex items-start gap-2 text-[13px] text-negative">
                    <TriangleAlert size={16} strokeWidth={1.5} className="mt-px shrink-0" />
                    The message could not be sent. Try again, or email {EMAIL}
                  </p>
                )}

                <button type="submit" disabled={status === 'sending'}
                  className="inline-flex h-11 w-full items-center justify-center rounded-control bg-accent text-[15px] font-medium text-white transition-colors duration-150 ease-[var(--ease-out)] hover:bg-accent-strong disabled:opacity-60">
                  {status === 'sending' ? 'Sending' : 'Send message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
