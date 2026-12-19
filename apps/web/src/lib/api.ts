import type { RespuestaError } from '@colca/contratos';

export class ErrorApi extends Error {
  constructor(mensaje: string, readonly estado: number, readonly codigo?: RespuestaError['codigo']) {
    super(mensaje);
  }

  /** El servidor no llegó a decidir: conviene volver a intentar lo mismo más tarde. */
  get pasajero(): boolean {
    return this.estado === 0 || this.estado >= 500 || [401, 408, 429].includes(this.estado);
  }
}

interface Opciones { metodo?: 'POST' | 'PUT'; datos?: unknown; espera?: number }

/** Habla con el servidor. Todo fallo sale como ErrorApi con un mensaje que se puede mostrar. */
export async function api<T = void>(ruta: string, { metodo, datos, espera = 20_000 }: Opciones = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${ruta}`, {
      cache: 'no-store', signal: AbortSignal.timeout(espera),
      ...(metodo && { method: metodo, headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos ?? {}) }),
    });
    if (r.ok) return (r.status === 204 ? undefined : await r.json()) as T;
  } catch {
    throw new ErrorApi('No hay conexión. Revisa tu internet e intenta otra vez.', 0);
  }
  const cuerpo = (await r.json().catch(() => null)) as RespuestaError | null;
  throw new ErrorApi(cuerpo?.mensaje ?? 'El servidor no responde. Intenta en un momento.', r.status, cuerpo?.codigo);
}

export const mensajeDe = (e: unknown) => (e instanceof ErrorApi ? e.message : 'Algo falló. Intenta otra vez.');
