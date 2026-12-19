'use client';
import type { Sesion } from '@colca/contratos';
import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { api, ErrorApi, mensajeDe } from '@/lib/api';
import { Aviso, Boton } from './basicos';
import { Marca } from './marca';

/** Pide la sesión antes de mostrar una pantalla privada. Sin sesión, lleva a Entrar. */
export function ConSesion({ children }: { children: (sesion: Sesion) => ReactNode }) {
  const router = useRouter();
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api<Sesion>('/cuentas/yo').then(
      (s) => { setError(null); setSesion(s); },
      (e: unknown) => (e instanceof ErrorApi && e.estado === 401 ? router.replace('/entrar') : setError(mensajeDe(e))),
    );
  }, [router]);
  useEffect(cargar, [cargar]);

  if (error) return <Centro><Aviso>{error}</Aviso><Boton onClick={cargar}>Reintentar</Boton></Centro>;
  if (!sesion) return <Centro><p role="status" className="text-suave">Cargando…</p></Centro>;
  return children(sesion);
}

export function Centro({ children }: { children: ReactNode }) {
  return <main className="mx-auto grid max-w-md gap-5 px-4 py-8"><Marca />{children}</main>;
}

export function Salir() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="min-h-11 px-2 font-medium text-primario"
        onClick={() => api('/cuentas/salir', {}).then(() => router.replace('/entrar'), (e: unknown) => setError(mensajeDe(e)))}>
        Salir
      </button>
      {error && <Aviso>{error}</Aviso>}
    </>
  );
}
