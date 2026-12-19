'use client';
import type { AjusteStock, EdicionProducto, Movimiento, NuevoProducto, Producto } from '@colca/contratos';
import { aCentimos, aMilesimas, cantidad, ErrorDeDato, exigeMotivo } from '@colca/reglas';
import { useEffect, useState } from 'react';
import { api, mensajeDe } from '@/lib/api';
import { useEnvio } from '@/lib/envio';
import type { ProductoLocal } from '@/lib/local';
import { refrescarCatalogo } from '@/lib/ventas';
import { Aviso, Boton, Campo, Lista } from '@/ui/basicos';
import { Hoja } from '@/ui/hoja';
import { usePuesto } from '@/ui/marco';

const UNIDAD = { u: 'Unidad', kg: 'Kilo', l: 'Litro' };
const TIPO: Record<Movimiento['tipo'], string> = { inicial: 'Stock inicial', importacion: 'Subido desde Excel', ajuste: 'Ajuste', venta: 'Venta', anulacion: 'Venta anulada' };
const enSoles = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2));

export function FichaProducto({ producto, cerrar }: { producto: ProductoLocal | null; cerrar: (mensaje?: string) => void }) {
  const [vista, setVista] = useState<'datos' | 'stock'>('datos');
  return (
    <Hoja titulo={producto?.nombre ?? 'Nuevo producto'} cerrar={() => cerrar()}>
      {producto && (
        <div role="group" aria-label="Qué ver" className="mb-5 grid grid-cols-2 gap-2">
          {(['datos', 'stock'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}
              className="min-h-11 rounded-control border border-borde aria-pressed:border-primario aria-pressed:bg-primario-suave aria-pressed:font-semibold aria-pressed:text-primario">
              {v === 'datos' ? 'Datos' : `Stock: ${cantidad(producto.stockMil, producto.unidad)}`}
            </button>
          ))}
        </div>
      )}
      {producto && vista === 'stock' ? <Stock producto={producto} cerrar={cerrar} /> : <Datos producto={producto} cerrar={cerrar} />}
    </Hoja>
  );
}

function Datos({ producto, cerrar }: { producto: ProductoLocal | null; cerrar: (mensaje?: string) => void }) {
  const { negocio } = usePuesto();
  const ruta = `/negocios/${negocio.id}/productos`;
  // El mismo id en cada intento: reenviar no duplica el producto.
  const [id] = useState(() => crypto.randomUUID());
  const guardar = async (datos: EdicionProducto, mensaje: string) => {
    await api<Producto>(`${ruta}/${producto!.id}`, { metodo: 'PUT', datos });
    await refrescarCatalogo(negocio.id).catch(() => {});
    cerrar(mensaje);
  };
  const { alEnviar, enviando, error } = useEnvio(async (f) => {
    const texto = (campo: string) => String(f.get(campo) ?? '').trim();
    const precioC = aCentimos(texto('precio'), 'El precio');
    if (precioC === null) throw new ErrorDeDato('Escribe el precio.');
    const comunes = {
      nombre: texto('nombre'), codigoBarras: texto('codigo') || null, categoria: texto('categoria') || null,
      precioC, costoC: aCentimos(texto('costo'), 'El costo'), stockMinMil: aMilesimas(texto('minimo'), 'El stock mínimo') ?? 0,
    };
    if (producto) return guardar({ ...comunes, activo: producto.activo }, 'Cambios guardados.');
    const datos: NuevoProducto = { ...comunes, id, unidad: texto('unidad') as Producto['unidad'], stockMil: aMilesimas(texto('stock'), 'El stock') ?? 0 };
    await api<Producto>(ruta, { metodo: 'POST', datos });
    await refrescarCatalogo(negocio.id).catch(() => {});
    cerrar('Producto agregado.');
  });
  const activar = useEnvio(async () => {
    const { nombre, codigoBarras, categoria, precioC, costoC, stockMinMil, activo } = producto!;
    await guardar({ nombre, codigoBarras, categoria, precioC, costoC, stockMinMil, activo: !activo }, activo ? 'Producto quitado. Sus ventas se conservan.' : 'Producto activado.');
  });

  return (
    <div className="grid gap-3">
      <form onSubmit={alEnviar} className="grid grid-cols-2 items-end gap-4">
        <div className="col-span-2"><Campo etiqueta="Nombre" name="nombre" maxLength={120} autoComplete="off" defaultValue={producto?.nombre} autoFocus={!producto} /></div>
        <Campo etiqueta="Precio (S/)" name="precio" inputMode="decimal" autoComplete="off" defaultValue={enSoles(producto?.precioC)} />
        <Campo etiqueta="Costo (S/)" name="costo" inputMode="decimal" autoComplete="off" defaultValue={enSoles(producto?.costoC)} opcional />
        {!producto && <Lista etiqueta="Se vende por" name="unidad" opciones={UNIDAD} />}
        {!producto && <Campo etiqueta="Stock" name="stock" inputMode="decimal" autoComplete="off" opcional />}
        <Campo etiqueta="Stock mínimo" name="minimo" inputMode="decimal" autoComplete="off" defaultValue={producto?.stockMinMil ? producto.stockMinMil / 1000 : ''} opcional />
        <Campo etiqueta="Categoría" name="categoria" maxLength={40} autoComplete="off" defaultValue={producto?.categoria ?? ''} opcional />
        <div className="col-span-2"><Campo etiqueta="Código de barras" name="codigo" maxLength={32} autoComplete="off" defaultValue={producto?.codigoBarras ?? ''} opcional /></div>
        {error && <div className="col-span-2"><Aviso>{error}</Aviso></div>}
        <Boton type="submit" disabled={enviando} className="col-span-2">{enviando ? 'Guardando…' : producto ? 'Guardar cambios' : 'Guardar producto'}</Boton>
      </form>
      {producto && (
        <form onSubmit={activar.alEnviar} className="grid gap-3">
          {activar.error && <Aviso>{activar.error}</Aviso>}
          <Boton type="submit" tipo="secundario" disabled={activar.enviando}>{producto.activo ? 'Quitar del inventario' : 'Volver a activar'}</Boton>
        </form>
      )}
    </div>
  );
}

function Stock({ producto, cerrar }: { producto: ProductoLocal; cerrar: (mensaje?: string) => void }) {
  const { negocio } = usePuesto();
  const ruta = `/negocios/${negocio.id}/productos/${producto.id}`;
  const [id] = useState(() => crypto.randomUUID());
  const [kardex, setKardex] = useState<Movimiento[] | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    api<Movimiento[]>(`${ruta}/movimientos`).then(setKardex, (e: unknown) => setFallo(mensajeDe(e)));
  }, [ruta]);
  const { alEnviar, enviando, error } = useEnvio(async (f) => {
    const contadoMil = aMilesimas(String(f.get('contado')), 'La cantidad');
    if (contadoMil === null) throw new ErrorDeDato('Escribe cuánto contaste.');
    const datos: AjusteStock = { id, contadoMil, motivo: String(f.get('motivo')).trim() };
    await api<Producto>(`${ruta}/ajustes`, { metodo: 'POST', datos });
    await refrescarCatalogo(negocio.id).catch(() => {});
    cerrar('Stock ajustado.');
  });
  return (
    <div className="grid gap-6">
      <form onSubmit={alEnviar} className="grid gap-4">
        <Campo etiqueta="Cuánto hay en realidad" name="contado" inputMode="decimal" autoComplete="off" />
        <Campo etiqueta="Motivo" name="motivo" maxLength={200} autoComplete="off" opcional={!exigeMotivo(negocio.rol, 'stock.ajustar')} />
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Ajustar stock'}</Boton>
      </form>
      <section aria-labelledby="kardex">
        <h3 id="kardex" className="mb-2 font-semibold">Movimientos</h3>
        {fallo && <Aviso tono="atencion">{fallo}</Aviso>}
        {!kardex && !fallo && <p role="status" className="text-suave">Cargando…</p>}
        {kardex?.length === 0 && <p className="text-suave">Todavía no hay movimientos.</p>}
        <ul className="divide-y divide-borde">
          {kardex?.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-2.5">
              <span className="min-w-0"><span className="block">{TIPO[m.tipo]}{m.motivo && `: ${m.motivo}`}</span>
                <span className="text-sm text-suave wrap-anywhere">{new Date(m.creado).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' })} · {m.persona}</span></span>
              <span className="font-semibold tabular-nums whitespace-nowrap">{m.cantidadMil > 0 && '+'}{cantidad(m.cantidadMil, producto.unidad)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
