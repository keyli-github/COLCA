/**
 * Quién puede qué. Se comprueba siempre en el servidor; la web solo esconde botones.
 * El encargado ve costos, porque registra compras, pero no ve ganancias.
 */
export const ROLES = ['dueno', 'encargado', 'cajero', 'lector'] as const;
export type Rol = (typeof ROLES)[number];
export const NOMBRE_ROL: Record<Rol, string> = {
  dueno: 'Dueño',
  encargado: 'Encargado',
  cajero: 'Cajero',
  lector: 'Solo ver',
};

const OPERAR = ['vender', 'fiar', 'caja', 'productos.ver'] as const;
const ADMINISTRAR = [
  'anular', 'gasto', 'productos.editar', 'stock.ajustar', 'compras',
  'ver.costos', 'ver.reportes', 'clientes.limite', 'pasar.limite',
] as const;
const SOLO_DUENO = ['ver.ganancias', 'equipo', 'plan', 'auditoria'] as const;

export type Accion = (typeof OPERAR | typeof ADMINISTRAR | typeof SOLO_DUENO)[number];

const TABLA: Record<Rol, readonly Accion[]> = {
  dueno: [...OPERAR, ...ADMINISTRAR, ...SOLO_DUENO],
  encargado: [...OPERAR, ...ADMINISTRAR],
  cajero: OPERAR,
  lector: ['productos.ver', 'ver.costos', 'ver.ganancias', 'ver.reportes'],
};

export const puede = (rol: Rol, accion: Accion): boolean => TABLA[rol].includes(accion);

/** Acciones que exigen escribir un motivo. */
export const exigeMotivo = (rol: Rol, accion: Accion): boolean =>
  rol !== 'dueno' && (accion === 'anular' || accion === 'stock.ajustar');
