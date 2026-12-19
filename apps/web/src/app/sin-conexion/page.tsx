import type { Metadata } from 'next';
import { Centro } from '@/ui/sesion';

export const metadata: Metadata = { title: 'Sin conexión' };

export default function SinConexion() {
  return (
    <Centro>
      <h1 className="text-3xl">Sin conexión</h1>
      <p className="text-lg text-suave">Revisa tu internet y vuelve a abrir la página.</p>
    </Centro>
  );
}
