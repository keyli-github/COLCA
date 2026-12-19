'use client';
import type { Sesion } from '@colca/contratos';
import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { api, ErrorApi, mensajeDe } from '@/lib/api';
import { guardarSesion, leerSesion, olvidar } from '@/lib/local';
import { Aviso, Boton } from './basicos';
import { Marca } from './marca';

/**
 * Pide la sesión antes de mostrar una pantalla privada. Abre al instante con la guardada en el celular
 * y la confirma con el servidor. Solo si el servidor dice que ya no vale, lleva a Entrar.
 */
export function ConSesion({ children }: { children: (sesion: Sesion) => ReactNode }) {
  const router = useRouter();
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const guardada = await leerSesion();
    // Sin negocio todavía no hay nada que hacer sin señal: se espera al servidor.
    const sirve = guardada?.negocios.length ? guardada : undefined;
    if (sirve) setSesion(sirve);
    try {
      const s = await api<Sesion>('/cuentas/yo');
      // Entró otra persona: no debe ver el catálogo ni los costos de la anterior.
      if (guardada && guardada.usuario.id !== s.usuario.id) await olvidar();
      await guardarSesion(s);
      setError(null);
      setSesion(s);
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 401) {
        await olvidar();
        router.replace('/entrar');
      } else if (!sirve) setError(mensajeDe(e));
    }
  }, [router]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de esperar al servidor.
  useEffect(() => { void cargar(); }, [cargar]);

  if (sesion) return children(sesion);
  if (error) return <Centro><Aviso>{error}</Aviso><Boton onClick={() => void cargar()}>Reintentar</Boton></Centro>;
  return <Centro><p role="status" className="text-suave">Cargando…</p></Centro>;
}

export function Centro({ children }: { children: ReactNode }) {
  return <main className="mx-auto grid max-w-md gap-5 px-4 py-8"><Marca />{children}</main>;
}
