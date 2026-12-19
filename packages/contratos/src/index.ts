/** Formas de los datos que cruzan entre la web y el servidor. Las dos partes validan con esto. */
import { z } from 'zod';

const MAXIMO = 2_147_483_647;
const centimos = z.number().int().min(0).max(MAXIMO);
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

export const nuevoProducto = z.object({
  id: idDelCelular,
  nombre: nombre(120),
  codigoBarras: z.string().trim().regex(/^[0-9A-Za-z-]{3,32}$/, 'El código no es válido.').nullable().default(null),
  unidad: z.enum(UNIDADES),
  precioC: centimos,
  costoC: centimos.nullable().default(null),
});
export type NuevoProducto = z.input<typeof nuevoProducto>;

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
  precioC: number;
  /** No viene si la persona no puede ver costos. */
  costoC?: number | null;
}

export interface Sesion {
  usuario: { id: string; correo: string };
  negocios: Negocio[];
}

export interface RespuestaError {
  mensaje: string;
}
