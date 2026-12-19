/** Formas de los datos que cruzan entre la web y el servidor. Las dos partes validan con esto. */
import { MAXIMO_ENTERO, total } from '@colca/reglas';
import { z } from 'zod';

const centimos = z.number().int().min(0).max(MAXIMO_ENTERO);
/** Hasta S/ 1 000 000 por producto y 10 000 unidades por línea: las cuentas caben en enteros exactos. */
const precio = z.number().int().min(0).max(100_000_000, 'El precio es demasiado alto.');
const MAXIMO_CANTIDAD = 10_000_000;
const existencia = z.number().int().max(1_000_000_000, 'La cantidad es demasiado grande.');
const nombre = (max: number) => z.string().trim().min(1, 'Escribe un nombre.').max(max, `Máximo ${max} letras.`);

/** Lo crea el celular: si el mismo envío llega varias veces, se guarda una sola. */
export const idDelCelular = z.uuid('Falta el código de la operación.');

export const RUBROS = ['bodega', 'minimarket'] as const;
export const UNIDADES = ['u', 'kg', 'l'] as const;
export const METODOS = ['efectivo', 'yape', 'plin', 'tarjeta'] as const;
export const MODOS = ['simple', 'avanzado'] as const;

export const entrarConCorreo = z.object({ correo: z.email('Escribe un correo válido.').max(200).toLowerCase() });
export type EntrarConCorreo = z.infer<typeof entrarConCorreo>;

export const nuevoNegocio = z.object({
  id: idDelCelular,
  nombre: nombre(80),
  ciudad: z.string().trim().max(80).nullable().default(null),
  rubro: z.enum(RUBROS),
  modo: z.enum(MODOS),
  metodos: z.array(z.enum(METODOS)).min(1, 'Elige al menos una forma de pago.').transform((m) => [...new Set(m)]),
});
export type NuevoNegocio = z.input<typeof nuevoNegocio>;

const categoria = z.string().trim().max(40, 'La categoría es muy larga.').nullable().default(null).transform((c) => c || null);
const datosProducto = {
  nombre: nombre(120),
  codigoBarras: z.string().trim().regex(/^[0-9A-Za-z-]{3,32}$/, 'El código no es válido.').nullable().default(null),
  categoria,
  precioC: precio,
  costoC: precio.nullable().default(null),
  stockMinMil: existencia.min(0).default(0),
};

export const nuevoProducto = z.object({
  ...datosProducto,
  id: idDelCelular,
  unidad: z.enum(UNIDADES),
  stockMil: existencia.min(0, 'El stock no puede ser negativo.').default(0),
});
export type NuevoProducto = z.input<typeof nuevoProducto>;

/** La unidad no se edita: cambiaría el sentido de todo lo ya vendido. */
export const edicionProducto = z.object({ ...datosProducto, activo: z.boolean() });
export type EdicionProducto = z.input<typeof edicionProducto>;

export const FILAS_POR_ENVIO = 500;
export const importacion = z.object({ filas: z.array(nuevoProducto).min(1).max(FILAS_POR_ENVIO) });
export type Importacion = z.input<typeof importacion>;
export interface ResultadoImportacion {
  creados: number;
  /** Nombres que ya estaban en el inventario. No se cambiaron. */
  yaEstaban: string[];
}

const motivo = z.string().trim().max(200, 'El motivo es muy largo.').default('');
export const ajusteStock = z.object({ id: idDelCelular, contadoMil: existencia.min(0, 'El stock no puede ser negativo.'), motivo });
export type AjusteStock = z.input<typeof ajusteStock>;

export const itemVenta = z.object({
  /** Vacío en la venta rápida por monto. */
  productoId: z.uuid().nullable(),
  nombre: nombre(120),
  unidad: z.enum(UNIDADES),
  cantidadMil: z.number().int().min(1).max(MAXIMO_CANTIDAD),
  precioC: precio,
});
export type ItemVenta = z.infer<typeof itemVenta>;

export const nuevaVenta = z.object({
  id: idDelCelular,
  /** Hora del celular. */
  hecha: z.iso.datetime(),
  /** true = ya se cobró y se envía después. El servidor la guarda siempre y, si algo no calza, la marca por revisar. */
  sinSenal: z.boolean(),
  metodo: z.enum(METODOS),
  recibidoC: centimos.nullable().default(null),
  items: z.array(itemVenta).min(1, 'La venta no tiene productos.').max(500),
}).refine((v) => total(v.items) <= MAXIMO_ENTERO, 'El total de la venta es demasiado grande.');
export type NuevaVenta = z.input<typeof nuevaVenta>;

export const anulacion = z.object({ motivo });
export const descarte = z.object({ motivo: z.string().trim().min(3, 'Escribe por qué la descartas.').max(200), venta: nuevaVenta });
export type Descarte = z.input<typeof descarte>;

export interface Venta {
  id: string;
  hecha: string;
  vendedor: string;
  totalC: number;
  metodo: (typeof METODOS)[number];
  sinSenal: boolean;
  anulada: boolean;
  motivoAnulacion: string | null;
  items: ItemVenta[];
}
export interface VentasDelDia {
  dia: string;
  ventas: Venta[];
  /** No viene si la persona solo ve sus propias ventas. */
  totalC?: number;
}

export interface Movimiento {
  id: string;
  tipo: 'inicial' | 'importacion' | 'ajuste' | 'venta' | 'anulacion';
  cantidadMil: number;
  motivo: string | null;
  persona: string;
  creado: string;
}

export interface Revision {
  id: string;
  ventaId: string;
  motivo: 'precio' | 'producto' | 'hora' | 'descartada';
  /** Frases listas para mostrar. */
  detalle: string[];
  persona: string;
  creada: string;
}

export interface Negocio {
  id: string;
  nombre: string;
  ciudad: string | null;
  rubro: (typeof RUBROS)[number];
  modo: (typeof MODOS)[number];
  metodos: (typeof METODOS)[number][];
  rol: 'dueno' | 'encargado' | 'cajero' | 'lector';
}

export interface Producto {
  id: string;
  nombre: string;
  codigoBarras: string | null;
  unidad: (typeof UNIDADES)[number];
  categoria: string | null;
  precioC: number;
  stockMil: number;
  stockMinMil: number;
  activo: boolean;
  /** No viene si la persona no puede ver costos. */
  costoC?: number | null;
}

export interface Sesion {
  usuario: { id: string; correo: string };
  negocios: Negocio[];
}

export interface RespuestaError {
  mensaje: string;
  /** catalogo_cambio: con señal, un precio o producto ya no es el que tenía el celular. */
  codigo?: 'catalogo_cambio';
}
