'use client';
import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

/** In-truck screens fill the whole display, so they get no website navigation or footer. */
const SCREEN_PREFIXES = ['/kitchen', '/counter', '/kiosk', '/status'];

export default function Chrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isScreen = SCREEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return (
    <>
      {!isScreen && <Navbar />}
      {children}
      {!isScreen && <Footer />}
    </>
  );
}
