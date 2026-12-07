import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  tone?: 'chili' | 'saffron' | 'char';
  children?: ReactNode;
}

const TONES = {
  chili: { band: 'bg-chili text-cream', sub: 'text-cream/80', dots: 'bg-dots' },
  saffron: { band: 'bg-saffron text-ink', sub: 'text-ink/75', dots: 'bg-dots-dark' },
  char: { band: 'bg-char text-cream', sub: 'text-cream/75', dots: 'bg-dots' },
} as const;

/** Colored page title band with a dashed road line along the bottom. */
export default function PageHeader({ title, subtitle, tone = 'chili', children }: PageHeaderProps) {
  const t = TONES[tone];
  return (
    <header className={`relative overflow-hidden ${t.band}`}>
      <div className={`absolute inset-0 ${t.dots}`} aria-hidden="true" />
      <div className="relative mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-6 px-6 pb-16 pt-16 sm:pt-20">
        <div className="animate-rise">
          <h1 className="font-display text-5xl leading-[1.05] tracking-[-0.02em] sm:text-7xl">{title}</h1>
          {subtitle && <p className={`mt-4 max-w-xl text-lg leading-[28px] ${t.sub}`}>{subtitle}</p>}
        </div>
        {children && <div className="animate-rise">{children}</div>}
      </div>
      <div className="road-dashes h-1.5 opacity-90" aria-hidden="true" />
    </header>
  );
}
