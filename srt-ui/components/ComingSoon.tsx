import Link from 'next/link';
import { Mail, Phone } from 'lucide-react';
import PageHeader from '@/components/PageHeader';

interface ComingSoonProps {
  page: string;
  message: string;
}

const buttonClass =
  'inline-flex h-11 items-center justify-center gap-2 rounded-control px-6 text-[15px] font-medium transition-colors duration-150 ease-[var(--ease-out)]';

export default function ComingSoon({ page, message }: ComingSoonProps) {
  return (
    <div className="pt-16">
      <PageHeader title={page} subtitle={message} tone="saffron" />
      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex flex-wrap gap-3">
          <a href="tel:+14699331897" className={`${buttonClass} bg-accent text-white hover:bg-accent-strong`}>
            <Phone size={16} strokeWidth={1.5} /> Call us
          </a>
          <a href="mailto:contact@spiceroadtruck.com" className={`${buttonClass} border border-line bg-card text-ink hover:bg-raised`}>
            <Mail size={16} strokeWidth={1.5} /> Email us
          </a>
          <Link href="/" className={`${buttonClass} text-ink-2 hover:text-ink`}>Back to home</Link>
        </div>
      </div>
    </div>
  );
}
