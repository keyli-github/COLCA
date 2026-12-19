'use client';
import type { Negocio, Sesion } from '@colca/contratos';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { api, mensajeDe } from '@/lib/api';
import { local, olvidar } from '@/lib/local';
import { refrescarCatalogo, sincronizar } from '@/lib/ventas';
import { Aviso, Boton } from './basicos';
import { Hoja } from './hoja';
import { Marca } from './marca';

interface Puesto { negocio: Negocio; usuario: Sesion['usuario'] }
const Contexto = createContext<Puesto | null>(null);
export function usePuesto(): Puesto {
  const p = useContext(Contexto);
  if (!p) throw new Error('usePuesto va dentro del mostrador.');
  return p;
}

const suscribir = (avisar: () => void) => {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => {
    window.removeEventListener('online', avisar);
    window.removeEventListener('offline', avisar);
  };
};
export const useSenal = () => useSyncExternalStore(suscribir, () => navigator.onLine, () => true);

const SECCIONES = [
  { ruta: '/vender', nombre: 'Vender', dibujo: 'M3 4h2l2.4 11h10.2L20 7H6.2M9 20h.01M17 20h.01' },
  { ruta: '/ventas', nombre: 'Ventas', dibujo: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6' },
  { ruta: '/inventario', nombre: 'Inventario', dibujo: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9 8-4.5M12 12 4 7.5m8 4.5v9' },
] as const;

/** Cabecera, menú y envío automático de lo pendiente. Envuelve todas las pantallas del mostrador. */
export function Marco({ negocio, usuario, children }: Puesto & { children: ReactNode }) {
  const aqui = usePathname();
  const senal = useSenal();
  const pendientes = useLiveQuery(() => local.salida.where({ negocioId: negocio.id }).toArray(), [negocio.id]) ?? [];
  const porDecidir = pendientes.filter((p) => p.rechazo).length;
  const deOtros = pendientes.find((p) => p.usuarioId !== usuario.id);

  useEffect(() => {
    const ponerAlDia = async () => {
      await sincronizar(usuario.id);
      await refrescarCatalogo(negocio.id);
    };
    // Sin señal fallan y no pasa nada: se repiten al volver.
    const intentar = () => { if (document.visibilityState === 'visible') ponerAlDia().catch(() => {}); };
    intentar();
    const cada = setInterval(() => { sincronizar(usuario.id).catch(() => {}); }, 20_000);
    window.addEventListener('online', intentar);
    document.addEventListener('visibilitychange', intentar);
    return () => {
      clearInterval(cada);
      window.removeEventListener('online', intentar);
      document.removeEventListener('visibilitychange', intentar);
    };
  }, [negocio.id, usuario.id]);

  return (
    <Contexto value={{ negocio, usuario }}>
      <div className="mx-auto max-w-5xl px-4 pt-4 pb-40">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3"><Marca /><p className="truncate text-suave">{negocio.nombre}</p></div>
          <Salir pendientes={pendientes.length} />
        </header>
        {(!senal || pendientes.length > 0) && (
          <div className="mb-4">
            <Aviso tono="atencion">
              {!senal && 'Sin conexión. Puedes seguir vendiendo. '}
              {pendientes.length > 0 && (
                <Link href="/ventas" className="font-semibold underline">
                  {pendientes.length === 1 ? '1 venta por enviar' : `${pendientes.length} ventas por enviar`}
                </Link>
              )}
              {porDecidir > 0 && '. Alguna necesita que la revises'}
              {deOtros && `. Las de ${deOtros.correo} se envían cuando esa persona entre`}
            </Aviso>
          </div>
        )}
        <main>{children}</main>
      </div>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-borde bg-tarjeta pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid max-w-md grid-cols-3">
          {SECCIONES.map((s) => (
            <li key={s.ruta}>
              <Link href={s.ruta} aria-current={aqui === s.ruta ? 'page' : undefined}
                className="grid min-h-16 place-items-center content-center gap-0.5 text-sm text-suave aria-[current=page]:font-semibold aria-[current=page]:text-primario">
                <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={s.dibujo} /></svg>
                {s.nombre}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Contexto>
  );
}

function Salir({ pendientes }: { pendientes: number }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function salir() {
    try {
      await api('/cuentas/salir', { metodo: 'POST' });
      await olvidar();
      router.replace('/entrar');
    } catch (e) {
      setError(mensajeDe(e));
      setAbierta(true);
    }
  }
  return (
    <>
      <button type="button" className="min-h-11 shrink-0 px-2 font-medium text-primario" onClick={() => (pendientes ? setAbierta(true) : void salir())}>Salir</button>
      {abierta && (
        <Hoja titulo="¿Salir de Colca?" cerrar={() => { setAbierta(false); setError(null); }}>
          <div className="grid gap-4">
            {pendientes > 0 && <p>Todavía hay ventas sin enviar ({pendientes}). Quedan en este celular y se envían cuando vuelva a entrar quien las hizo.</p>}
            {error && <Aviso>{error}</Aviso>}
            <Boton onClick={() => void salir()}>Salir</Boton>
          </div>
        </Hoja>
      )}
    </>
  );
}
