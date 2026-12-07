import type { Metadata } from 'next';
import { DM_Sans, Bricolage_Grotesque } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { AuthProvider } from '@/lib/authContext';
import { CartProvider } from '@/lib/cartContext';

const bodyFont = DM_Sans({ variable: '--font-body', subsets: ['latin'] });
const headingFont = Bricolage_Grotesque({ variable: '--font-heading', subsets: ['latin'] });

export const metadata: Metadata = {
    title: 'Spice Road Truck',
    description: 'Indo-American Street Fusion Food Truck in Atlanta',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body className={`${bodyFont.variable} ${headingFont.variable} antialiased`}>
                <AuthProvider>
                    <CartProvider>
                        <Navbar />
                        {children}
                        <Footer />
                    </CartProvider>
                </AuthProvider>
            </body>
        </html>
    );
}
