'use client';
import type { ItemVenta, METODOS } from '@colca/contratos';
import { aCentimos, aMilesimas, ErrorDeDato, soles, subtotal, total } from '@colca/reglas';
import { useState } from 'react';
import { useEnvio } from '@/lib/envio';
import { cambiarCarrito } from '@/lib/local';
import { vender } from '@/lib/ventas';
import { Aviso, Boton, Campo, Opcion } from '@/ui/basicos';
import { Hoja } from '@/ui/hoja';
import { usePuesto } from '@/ui/marco';

type Metodo = (typeof METODOS)[number];
const METODO: Record<Metodo, string> = { efectivo: 'Efectivo', yape: 'Yape', plin: 'Plin', tarjeta: 'Tarjeta' };
const POR = { u: 'unidad', kg: 'kilo', l: 'litro' };

export function PorMonto({ cerrar, alAgregar }: { cerrar: () => void; alAgregar: () => void }) {
  const { negocio } = usePuesto();
  const { alEnviar, error } = useEnvio(async (f) => {
    const precioC = aCentimos(String(f.get('monto')), 'El monto');
    if (!precioC || precioC < 0) throw new ErrorDeDato('Escribe un monto mayor que cero.');
    const nombre = String(f.get('nombre')).trim() || 'Varios';
    await cambiarCarrito(negocio.id, (l) => [...l, { productoId: null, nombre, unidad: 'u', cantidadMil: 1000, precioC }]);
    alAgregar();
  });
  return (
    <Hoja titulo="Venta por monto" cerrar={cerrar}>
      <form onSubmit={alEnviar} className="grid gap-4">
        <p className="text-suave">Para vender sin buscar el producto. No descuenta stock.</p>
        <Campo etiqueta="Monto (S/)" name="monto" inputMode="decimal" autoComplete="off" autoFocus />
        <Campo etiqueta="Qué es" name="nombre" maxLength={120} autoComplete="off" opcional />
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit">Agregar a la venta</Boton>
      </form>
    </Hoja>
  );
}

interface PropsCobrar { items: ItemVenta[]; quitados: string[]; cerrar: () => void; alVender: (mensaje: string) => void }

export function Cobrar({ items: enCarrito, quitados, cerrar, alVender }: PropsCobrar) {
  const { negocio, usuario } = usePuesto();
  const [metodo, setMetodo] = useState<Metodo>(negocio.metodos[0] ?? 'efectivo');
  const [recibido, setRecibido] = useState('');
  const [cambio, setCambio] = useState<string | null>(null);
  // Al confirmar, el carrito ya se vació: se sigue mostrando lo que se está cobrando.
  const [cobrando, setCobrando] = useState<ItemVenta[] | null>(null);
  const items = cobrando ?? enCarrito;
  const totalC = total(items);

  let recibidoC: number | null = null;
  try { recibidoC = metodo === 'efectivo' ? aCentimos(recibido, 'Lo recibido') : null; } catch { /* se avisa al confirmar */ }
  const vueltoC = recibidoC !== null && recibidoC > totalC ? recibidoC - totalC : 0;

  const poner = (n: number, cantidadMil: number) => cambiarCarrito(negocio.id, (l) =>
    (cantidadMil > 0 ? l.map((i, k) => (k === n ? { ...i, cantidadMil } : i)) : l.filter((_, k) => k !== n)));

  const { alEnviar, enviando, error, limpiarError } = useEnvio(async () => {
    setCambio(null);
    const pago = metodo === 'efectivo' ? aCentimos(recibido, 'Lo recibido') : null;
    if (pago !== null && pago < totalC) throw new ErrorDeDato(`Faltan ${soles(totalC - pago)} para completar el pago.`);
    setCobrando(items);
    const r = await vender({ negocioId: negocio.id, usuarioId: usuario.id, correo: usuario.correo }, { metodo, recibidoC: pago, items })
      .finally(() => setCobrando(null));
    if (r.estado === 'cambio') return setCambio(r.mensaje);
    const cobrado = `${soles(totalC)} en ${METODO[metodo].toLowerCase()}.${vueltoC ? ` Vuelto: ${soles(vueltoC)}.` : ''}`;
    alVender(r.estado === 'guardada' ? `Venta guardada. ${cobrado}` : `Venta guardada en este celular. ${cobrado} Se enviará sola cuando haya conexión.`);
  });

  return (
    <Hoja titulo="Tu venta" cerrar={cerrar}>
      {items.length === 0 ? <p className="text-suave">No quedan productos en esta venta.</p> : (
        <form onSubmit={alEnviar} className="grid gap-5">
          <ul className="divide-y divide-borde">
            {items.map((i, n) => (
              <li key={i.productoId ?? n} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 py-3">
                <p className="font-medium wrap-anywhere">{i.nombre}</p>
                <p className="text-right font-semibold tabular-nums">{soles(subtotal(i.cantidadMil, i.precioC))}</p>
                <p className="text-sm text-suave">{soles(i.precioC)} por {POR[i.unidad]}</p>
                <Cuantos item={i} poner={(c) => void poner(n, c)} />
              </li>
            ))}
          </ul>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1.5 font-medium">Cómo paga</legend>
            {negocio.metodos.map((m) => <Opcion key={m} type="radio" name="metodo" checked={metodo === m} onChange={() => setMetodo(m)}>{METODO[m]}</Opcion>)}
          </fieldset>
          {metodo === 'efectivo' && (
            <Campo etiqueta="Con cuánto paga (S/)" name="recibido" inputMode="decimal" autoComplete="off" value={recibido} onChange={(e) => { setRecibido(e.target.value); limpiarError(); }} opcional />
          )}
          <div className="sticky bottom-0 -mx-5 -mb-5 grid gap-3 border-t border-borde bg-tarjeta px-5 py-4">
            {cambio && <Aviso tono="atencion">Cambió el inventario. {cambio} Revisa el total y confirma otra vez.</Aviso>}
            {quitados.length > 0 && <Aviso tono="atencion">Ya no está en el inventario: {quitados.join(', ')}. Quítalo de la venta para seguir.</Aviso>}
            {error && <Aviso>{error}</Aviso>}
            <p className="flex items-baseline justify-between"><span className="text-lg">Total</span><span className="text-3xl font-semibold tabular-nums">{soles(totalC)}</span></p>
            {vueltoC > 0 && <p role="status" className="flex justify-between text-lg font-semibold"><span>Vuelto:</span> <span className="tabular-nums">{soles(vueltoC)}</span></p>}
            <Boton type="submit" disabled={enviando || quitados.length > 0}>{enviando ? 'Guardando…' : 'Confirmar venta'}</Boton>
          </div>
        </form>
      )}
    </Hoja>
  );
}

function Cuantos({ item, poner }: { item: ItemVenta; poner: (cantidadMil: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const boton = 'size-11 rounded-control border border-control text-xl font-semibold text-primario active:bg-primario-suave';
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className={boton} aria-label={`Quitar uno de ${item.nombre}`} onClick={() => poner(item.cantidadMil - 1000)}>−</button>
      <input value={texto ?? String(item.cantidadMil / 1000)} inputMode="decimal" autoComplete="off" aria-label={`Cantidad de ${item.nombre}`}
        className="h-11 w-16 rounded-control border border-control text-center tabular-nums"
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        onChange={(e) => {
          setTexto(e.target.value);
          // El total cambia mientras se escribe; a medio escribir se conserva la cantidad anterior.
          try { const n = aMilesimas(e.target.value); if (n && n > 0) poner(n); } catch { /* todavía no es un número */ }
        }}
        onBlur={() => setTexto(null)} />
      <button type="button" className={boton} aria-label={`Agregar uno de ${item.nombre}`} onClick={() => poner(item.cantidadMil + 1000)}>+</button>
    </div>
  );
}
