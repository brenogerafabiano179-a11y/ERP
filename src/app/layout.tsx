import type { Metadata, Viewport } from 'next'
import { Toaster } from 'sonner'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Growthfy ERP', template: '%s · Growthfy ERP' },
  description: 'Gestão empresarial completa: vendas, financeiro, estoque, serviços e muito mais.',
  robots: { index: false },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b7a5f' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        <Toaster position="bottom-right" richColors closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)', fontSize: 13 } }} />
      </body>
    </html>
  )
}
