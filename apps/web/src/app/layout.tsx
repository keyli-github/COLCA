import { SerwistProvider } from '@serwist/turbopack/react';
import type { Metadata, Viewport } from 'next';
import { Inter, Outfit } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const texto = Inter({ subsets: ['latin'], variable: '--letra-texto' });
const titulo = Outfit({ subsets: ['latin'], variable: '--letra-titulo' });

export const metadata: Metadata = {
  title: { default: 'Colca', template: '%s · Colca' },
  description: 'El cuaderno de tu bodega en el celular.',
};
export const viewport: Viewport = { themeColor: '#0B63F6' };

export default function Raiz({ children }: { children: ReactNode }) {
  return (
    <html lang="es-PE" className={`${texto.variable} ${titulo.variable}`}>
      <body>
        {/* reloadOnOnline recargaría la página al volver la señal y borraría lo que se está escribiendo. */}
        <SerwistProvider swUrl="/serwist/sw.js" disable={process.env.NODE_ENV === 'development'} reloadOnOnline={false} cacheOnNavigation={false}>
          {children}
        </SerwistProvider>
      </body>
    </html>
  );
}
