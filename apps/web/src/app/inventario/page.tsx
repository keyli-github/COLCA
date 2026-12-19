'use client';
import type { Negocio, NuevoProducto, Producto } from '@colca/contratos';
import { aCentimos, puede, soles } from '@colca/reglas';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, mensajeDe } from '@/lib/api';
import { useEnvio } from '@/lib/envio';
import { Aviso, Boton, Campo, Lista, Tarjeta } from '@/ui/basicos';
import { Marca } from '@/ui/marca';
import { ConSesion, Salir } from '@/ui/sesion';

const UNIDAD = { u: 'Unidad', kg: 'Kilo', l: 'Litro' };

export default function Pagina() {
  return <ConSesion>{(s) => (s.negocios[0] ? <Inventario negocio={s.negocios[0]} /> : <IrAConfigurar />)}</ConSesion>;
}

function IrAConfigurar() {
  const router = useRouter();
  useEffect(() => router.replace('/negocio'), [router]);
  return null;
}

function Inventario({ negocio }: { negocio: Negocio }) {
  const ruta = `/negocios/${negocio.id}/productos`;
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [agregando, setAgregando] = useState(false);

  const cargar = useCallback(
    () => api<Producto[]>(ruta).then((p) => { setError(null); setProductos(p); }, (e: unknown) => setError(mensajeDe(e))),
    [ruta],
  );
  useEffect(() => { void cargar(); }, [cargar]);

  const editable = puede(negocio.rol, 'productos.editar');
  return (
    <main className="mx-auto grid max-w-3xl gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-2"><Marca /><Salir /></header>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-suave">{negocio.nombre}</p>
          <h1 className="text-3xl">Inventario</h1>
        </div>
        {editable && !agregando && <Boton onClick={() => setAgregando(true)}>Agregar producto</Boton>}
      </div>

      {agregando && (
        <NuevoProductoForm ruta={ruta} cerrar={() => setAgregando(false)}
          alGuardar={() => { setAgregando(false); void cargar(); }} />
      )}
      {error && <div className="grid gap-3"><Aviso>{error}</Aviso><Boton tipo="secundario" onClick={() => void cargar()}>Reintentar</Boton></div>}
      {!error && !productos && <p role="status" className="text-suave">Cargando productos…</p>}
      {productos?.length === 0 && !agregando && (
        <Tarjeta className="text-center">
          <h2 className="text-xl">Todavía no hay productos</h2>
          <p className="mt-1 text-suave">{editable ? 'Empieza con los que más vendes.' : 'El dueño todavía no los carga.'}</p>
        </Tarjeta>
      )}
      {!!productos?.length && (
        <ul className="overflow-hidden rounded-tarjeta border border-borde bg-tarjeta">
          {productos.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 border-b border-borde px-5 py-4 last:border-0">
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere">{p.nombre}</p>
                <p className="text-sm text-suave">
                  {UNIDAD[p.unidad]}{p.costoC != null && ` · Costo ${soles(p.costoC)}`}
                </p>
              </div>
              <p className="shrink-0 text-lg font-semibold tabular-nums">{soles(p.precioC)}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function NuevoProductoForm({ ruta, cerrar, alGuardar }: { ruta: string; cerrar: () => void; alGuardar: () => void }) {
  // El mismo id en cada intento: reenviar no duplica el producto.
  const [id] = useState(() => crypto.randomUUID());
  const { alEnviar, enviando, error } = useEnvio(async (f) => {
    const texto = (campo: string) => String(f.get(campo) ?? '').trim();
    const datos: NuevoProducto = {
      id, nombre: texto('nombre'), codigoBarras: texto('codigo') || null, unidad: texto('unidad') as Producto['unidad'],
      precioC: aCentimos(texto('precio'), 'El precio') ?? 0, costoC: aCentimos(texto('costo'), 'El costo'),
    };
    await api<Producto>(ruta, datos);
    alGuardar();
  });
  return (
    <Tarjeta>
      <form onSubmit={alEnviar} className="grid gap-5 sm:grid-cols-2">
        <h2 className="text-2xl sm:col-span-2">Nuevo producto</h2>
        <div className="sm:col-span-2"><Campo etiqueta="Nombre" name="nombre" maxLength={120} autoFocus /></div>
        <Campo etiqueta="Precio de venta (S/)" name="precio" inputMode="decimal" autoComplete="off" />
        <Campo etiqueta="Costo (S/)" name="costo" inputMode="decimal" autoComplete="off" opcional />
        <Lista etiqueta="Se vende por" name="unidad" opciones={UNIDAD} />
        <Campo etiqueta="Código de barras" name="codigo" maxLength={32} autoComplete="off" opcional />
        {error && <div className="sm:col-span-2"><Aviso>{error}</Aviso></div>}
        <Boton tipo="secundario" onClick={cerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar producto'}</Boton>
      </form>
    </Tarjeta>
  );
}
