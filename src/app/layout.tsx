import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'Bloom', description: 'A small planner for your whole life.', robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Bloom', statusBarStyle: 'default' }, icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#fdf9f2' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" data-theme="cream" data-mode="light" data-letters="story" data-size="normal" suppressHydrationWarning><body>{children}</body></html>
}
