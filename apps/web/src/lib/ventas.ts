/** Registrar ventas y enviarlas. Toda venta se escribe en el celular antes de hablar con el servidor. */
import type { ItemVenta, NuevaVenta, Producto, Venta } from '@colca/contratos';
import { api, ErrorApi } from './api';
import { cambiarCarrito, local } from './local';

const ESPERA_AL_COBRAR = 6_000;

export type Resultado = { estado: 'guardada' | 'pendiente' } | { estado: 'cambio'; mensaje: string };

export async function vender(
  donde: { negocioId: string; usuarioId: string; correo: string },
  datos: { metodo: NuevaVenta['metodo']; recibidoC: number | null; items: ItemVenta[] },
): Promise<Resultado> {
  const venta = { ...datos, id: crypto.randomUUID(), hecha: new Date().toISOString() };
  // La venta entra a la cola y el carrito se vacía a la vez: si la app se cierra aquí, no se vende dos veces.
  await local.transaction('rw', local.salida, local.guardado, async () => {
    await local.salida.add({ ...donde, id: venta.id, venta, noAntesDe: Date.now() + ESPERA_AL_COBRAR + 2_000 });
    await cambiarCarrito(donde.negocioId, () => []);
  });
  try {
    if (navigator.onLine) {
      await api<Venta>(`/negocios/${donde.negocioId}/ventas`, { metodo: 'POST', datos: { ...venta, sinSenal: false }, espera: ESPERA_AL_COBRAR });
      await local.salida.delete(venta.id);
      await descontar(donde.negocioId, datos.items).catch(() => {}); // solo es lo que se muestra
      return { estado: 'guardada' };
    }
  } catch (e) {
    if (!(e instanceof ErrorApi)) throw e;
    if (!e.pasajero) {
      // El servidor dijo que no, y la persona sigue en la pantalla: todavía no es una venta hecha.
      await local.transaction('rw', local.salida, local.guardado, async () => {
        await local.salida.delete(venta.id);
        await cambiarCarrito(donde.negocioId, () => datos.items);
      });
      if (e.codigo !== 'catalogo_cambio') throw e;
      await refrescarCatalogo(donde.negocioId).catch(() => {});
      return { estado: 'cambio', mensaje: e.message };
    }
  }
  await local.salida.update(venta.id, { noAntesDe: 0 });
  await descontar(donde.negocioId, datos.items).catch(() => {}); // solo es lo que se muestra
  // Pide al navegador que no borre estos datos si falta espacio.
  void navigator.storage?.persist?.();
  return { estado: 'pendiente' };
}

/** Envía la cola de esta persona, en orden. Se detiene si el servidor no responde. */
export async function sincronizar(usuarioId: string): Promise<void> {
  // Un solo envío a la vez, aunque haya varias pestañas.
  await navigator.locks.request('colca-salida', { ifAvailable: true }, async (candado) => {
    if (!candado) return;
    const cola = (await local.salida.where({ usuarioId }).toArray())
      .filter((p) => !p.rechazo && p.noAntesDe <= Date.now())
      .sort((a, b) => a.venta.hecha.localeCompare(b.venta.hecha));
    for (const p of cola) {
      try {
        await api<Venta>(`/negocios/${p.negocioId}/ventas`, { metodo: 'POST', datos: { ...p.venta, sinSenal: true } });
        await local.salida.delete(p.id);
      } catch (e) {
        if (!(e instanceof ErrorApi) || e.pasajero) return;
        await local.salida.update(p.id, { rechazo: e.message });
      }
    }
  });
}

export async function refrescarCatalogo(negocioId: string): Promise<void> {
  const productos = await api<Producto[]>(`/negocios/${negocioId}/productos`);
  await local.transaction('rw', local.productos, local.salida, async () => {
    await local.productos.where({ negocioId }).delete();
    await local.productos.bulkPut(productos.map((p) => ({ ...p, negocioId })));
    // El servidor aún no conoce estas ventas: se restan para mostrar el stock real.
    for (const p of await local.salida.where({ negocioId }).toArray()) await descontar(negocioId, p.venta.items);
  });
}

const descontar = (negocioId: string, items: readonly ItemVenta[]) =>
  local.transaction('rw', local.productos, async () => {
    for (const i of items) {
      if (i.productoId) await local.productos.where({ '[negocioId+id]': [negocioId, i.productoId] }).modify((p) => { p.stockMil -= i.cantidadMil; });
    }
  });
