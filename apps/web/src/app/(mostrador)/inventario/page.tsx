'use client';
import { cantidad, normalizar, puede, soles } from '@colca/reglas';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { local, type ProductoLocal } from '@/lib/local';
import { Aviso, Boton, Etiqueta, Tarjeta } from '@/ui/basicos';
import { usePuesto, useSenal } from '@/ui/marco';
import { Importar } from './importar';
import { FichaProducto } from './producto';

const A_LA_VISTA = 100;

export default function Inventario() {
  const { negocio } = usePuesto();
  const senal = useSenal();
  const todos = useLiveQuery(() => local.productos.where({ negocioId: negocio.id }).toArray(), [negocio.id]);
  const [busca, setBusca] = useState('');
  const [quitados, setQuitados] = useState(false);
  const [abierta, setAbierta] = useState<{ producto: ProductoLocal | null } | 'importar' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!todos) return <p role="status" className="text-suave">Cargando productos…</p>;
  const editable = puede(negocio.rol, 'productos.editar');
  const hayQuitados = todos.some((p) => !p.activo);
  const texto = normalizar(busca);
  const lista = todos
    .filter((p) => p.activo !== (quitados && hayQuitados) && (!texto || normalizar(p.nombre).includes(texto) || p.codigoBarras === busca.trim()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const abrir = (cual: typeof abierta) => { setAviso(null); setAbierta(cual); };
  const cerrar = (mensaje?: string) => { setAbierta(null); if (mensaje) setAviso(mensaje); };

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Inventario</h1>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Boton tipo="secundario" disabled={!senal} onClick={() => abrir('importar')}>Subir Excel</Boton>
            <Boton disabled={!senal} onClick={() => abrir({ producto: null })}>Agregar producto</Boton>
          </div>
        )}
      </div>
      {aviso && <Aviso tono="bien">{aviso}</Aviso>}
      {todos.length === 0 ? (
        <Tarjeta className="text-center">
          <h2 className="text-xl">Todavía no hay productos</h2>
          <p className="mt-1 text-suave">{editable ? 'Empieza con los que más vendes, o sube tu Excel.' : 'El dueño todavía no los carga.'}</p>
        </Tarjeta>
      ) : (
        <>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} type="search" autoComplete="off" aria-label="Buscar producto o código" placeholder="Buscar producto o código"
            className="min-h-12 w-full rounded-control border border-control bg-tarjeta px-4 placeholder:text-suave" />
          {hayQuitados && (
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-primario" checked={quitados} onChange={(e) => setQuitados(e.target.checked)} />Ver los quitados</label>
          )}
          {lista.length === 0 && <p className="text-suave">No hay productos que mostrar.</p>}
          <ul className="overflow-hidden rounded-tarjeta border border-borde bg-tarjeta empty:hidden">
            {lista.slice(0, A_LA_VISTA).map((p) => (
              <li key={p.id} className="border-b border-borde last:border-0">
                <button type="button" disabled={!editable} onClick={() => abrir({ producto: p })}
                  className="flex min-h-16 w-full items-center justify-between gap-4 px-5 py-3 text-left enabled:hover:bg-primario-suave">
                  <span className="min-w-0">
                    <span className="block font-medium wrap-anywhere">{p.nombre}</span>
                    <span className="text-sm text-suave">{cantidad(p.stockMil, p.unidad)}{p.costoC != null && ` · Costo ${soles(p.costoC)}`}</span>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-1">
                    <span className="text-lg font-semibold tabular-nums">{soles(p.precioC)}</span>
                    {p.stockMil <= p.stockMinMil && p.activo && <Etiqueta tono="atencion">{p.stockMil <= 0 ? 'Sin stock' : 'Queda poco'}</Etiqueta>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {lista.length > A_LA_VISTA && <p className="text-suave">Se muestran {A_LA_VISTA} de {lista.length}. Escribe el nombre para encontrar el resto.</p>}
        </>
      )}
      {abierta === 'importar' && <Importar yaHay={todos} cerrar={cerrar} />}
      {abierta && abierta !== 'importar' && <FichaProducto producto={abierta.producto} cerrar={cerrar} />}
    </div>
  );
}
