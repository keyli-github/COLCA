/** Lo que se guarda en el celular para vender sin señal. */
import type { ItemVenta, NuevaVenta, Producto, Sesion } from '@colca/contratos';
import Dexie, { type Table } from 'dexie';

export type ProductoLocal = Producto & { negocioId: string };

export interface VentaPendiente {
  id: string;
  negocioId: string;
  /** Solo se envía con la sesión de quien vendió. */
  usuarioId: string;
  correo: string;
  venta: Omit<NuevaVenta, 'sinSenal'>;
  /** Mientras la pantalla intenta enviarla, la cola no la toca. */
  noAntesDe: number;
  /** El servidor la rechazó: necesita que una persona decida. */
  rechazo?: string;
}

interface Guardado { clave: string; valor: unknown }

class BaseLocal extends Dexie {
  productos!: Table<ProductoLocal, [string, string]>;
  salida!: Table<VentaPendiente, string>;
  guardado!: Table<Guardado, string>;

  constructor() {
    super('colca');
    this.version(1).stores({ productos: '[negocioId+id], negocioId', salida: 'id, negocioId, usuarioId', guardado: 'clave' });
  }
}
export const local = new BaseLocal();

export const leerSesion = async () => (await local.guardado.get('sesion'))?.valor as Sesion | undefined;
export const guardarSesion = (s: Sesion) => local.guardado.put({ clave: 'sesion', valor: s });

/** Al salir se borra todo menos las ventas sin enviar. */
export async function olvidar(): Promise<void> {
  await local.transaction('rw', local.productos, local.guardado, async () => {
    await local.productos.clear();
    await local.guardado.clear();
  });
}

/** La venta que se está armando. Sobrevive a cerrar la app. */
const claveCarrito = (negocioId: string) => `carrito:${negocioId}`;
export const leerCarrito = async (negocioId: string) => ((await local.guardado.get(claveCarrito(negocioId)))?.valor ?? []) as ItemVenta[];
/** Leer y escribir van en una transacción: dos toques rápidos suman dos. */
export const cambiarCarrito = (negocioId: string, cambio: (items: ItemVenta[]) => ItemVenta[]) =>
  local.transaction('rw', local.guardado, async () => {
    await local.guardado.put({ clave: claveCarrito(negocioId), valor: cambio(await leerCarrito(negocioId)) });
  });
