import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
export const metadata: Metadata = { title: 'Western Performance Horse Sales', description: 'Analyze western performance horse sales across events, disciplines, bloodlines, and years.' };
export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}<Analytics /></body></html>; }
