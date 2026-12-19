'use client';
import { cantidad, normalizar, puede, soles, total } from '@colca/reglas';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { cambiarCarrito, leerCarrito, local, type ProductoLocal } from '@/lib/local';
import { Aviso, Boton, estiloBoton, Tarjeta } from '@/ui/basicos';
import { usePuesto } from '@/ui/marco';
import { Cobrar, PorMonto } from './cobrar';

const A_LA_VISTA = 60;

export default function Vender() {
  const { negocio } = usePuesto();
  const productos = useLiveQuery(async () => (await local.productos.where({ negocioId: negocio.id }).toArray())
    .filter((p) => p.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [negocio.id]);
  const guardado = useLiveQuery(() => leerCarrito(negocio.id), [negocio.id]) ?? [];
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [hoja, setHoja] = useState<'venta' | 'monto' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!puede(negocio.rol, 'vender')) return <Tarjeta>Tu rol permite ver, no vender.</Tarjeta>;
  if (!productos) return <p role="status" className="text-suave">Cargando productos…</p>;

  // El carrito muestra siempre el precio actual del catálogo.
  const porId = new Map(productos.map((p) => [p.id, p]));
  const items = guardado.map((i) => (i.productoId ? { ...i, precioC: porId.get(i.productoId)?.precioC ?? i.precioC } : i));
  const agregar = (p: ProductoLocal) => {
    setAviso(null);
    return cambiarCarrito(negocio.id, (lista) => (lista.some((i) => i.productoId === p.id)
      ? lista.map((i) => (i.productoId === p.id ? { ...i, cantidadMil: i.cantidadMil + 1000 } : i))
      : [...lista, { productoId: p.id, nombre: p.nombre, unidad: p.unidad, cantidadMil: 1000, precioC: p.precioC }]));
  };

  const texto = normalizar(busca);
  const visibles = productos.filter((p) => (!categoria || p.categoria === categoria) && (!texto || normalizar(p.nombre).includes(texto) || p.codigoBarras === busca.trim()));
  const categorias = [...new Set(productos.flatMap((p) => p.categoria ?? []))].sort((a, b) => a.localeCompare(b, 'es'));

  /** Un lector de códigos USB escribe el código y pulsa Enter. */
  function alBuscar(e: FormEvent) {
    e.preventDefault();
    const codigo = busca.trim();
    const elegido = productos!.find((p) => p.codigoBarras && p.codigoBarras === codigo) ?? (texto && visibles.length === 1 ? visibles[0] : undefined);
    if (!elegido) return;
    void agregar(elegido);
    setBusca('');
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <h1 className="text-3xl">Vender</h1>
      {aviso && <Aviso tono="bien">{aviso}</Aviso>}
      <form onSubmit={alBuscar} role="search" className="flex gap-2">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} type="search" enterKeyHint="search" autoComplete="off"
          aria-label="Buscar producto o código" placeholder="Buscar"
          className="min-h-12 min-w-0 flex-1 rounded-control border border-control bg-tarjeta px-4 placeholder:text-suave" />
        <Boton tipo="secundario" onClick={() => { setAviso(null); setHoja('monto'); }}>Por monto</Boton>
      </form>
      {categorias.length > 0 && (
        <div role="group" aria-label="Categorías" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[null, ...categorias].map((c) => (
            <button key={c ?? ''} type="button" aria-pressed={categoria === c} onClick={() => setCategoria(c)}
              className="min-h-11 shrink-0 rounded-full border border-borde bg-tarjeta px-4 aria-pressed:border-primario aria-pressed:bg-primario-suave aria-pressed:font-semibold aria-pressed:text-primario">
              {c ?? 'Todos'}
            </button>
          ))}
        </div>
      )}
      {productos.length === 0 ? (
        <Tarjeta className="grid gap-3 text-center">
          <h2 className="text-xl">Todavía no hay productos</h2>
          <p className="text-suave">Puedes vender por monto ahora mismo, o cargar los que más vendes.</p>
          {puede(negocio.rol, 'productos.editar') && <Link href="/inventario" className={estiloBoton()}>Cargar productos</Link>}
        </Tarjeta>
      ) : visibles.length === 0 ? <p className="text-suave">Ningún producto coincide con lo que buscas.</p> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visibles.slice(0, A_LA_VISTA).map((p) => {
            const llevas = items.find((i) => i.productoId === p.id);
            return (
              <li key={p.id}>
                <button type="button" onClick={() => void agregar(p)}
                  className="grid h-full min-h-28 w-full content-between gap-2 rounded-tarjeta border border-borde bg-tarjeta p-4 text-left transition-colors duration-150 hover:border-primario active:bg-primario-suave">
                  <span>
                    <span className="block font-medium wrap-anywhere">{p.nombre}</span>
                    <span className={`text-sm ${p.stockMil <= p.stockMinMil ? 'text-atencion' : 'text-suave'}`}>
                      {p.stockMil <= 0 ? 'Sin stock' : `Quedan ${cantidad(p.stockMil, p.unidad)}`}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-lg font-semibold tabular-nums">{soles(p.precioC)}</span>
                    {llevas && <span className="rounded-full bg-primario px-2.5 py-0.5 text-sm font-semibold text-tarjeta tabular-nums">{llevas.cantidadMil / 1000}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {visibles.length > A_LA_VISTA && <p className="text-suave">Se muestran {A_LA_VISTA} de {visibles.length}. Escribe el nombre para encontrar el resto.</p>}

      {items.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 mx-auto grid max-w-md px-4 pb-3">
          <Boton onClick={() => { setAviso(null); setHoja('venta'); }}>Ver venta {soles(total(items))}</Boton>
        </div>
      )}
      {hoja === 'venta' && (
        <Cobrar items={items} quitados={items.filter((i) => i.productoId && !porId.has(i.productoId)).map((i) => i.nombre)} cerrar={() => setHoja(null)}
          alVender={(mensaje) => { setHoja(null); setAviso(mensaje); }} />
      )}
      {hoja === 'monto' && <PorMonto cerrar={() => setHoja(null)} alAgregar={() => setHoja('venta')} />}
    </div>
  );
}
