import type { RespuestaError } from '@colca/contratos';

export class ErrorApi extends Error {
  constructor(mensaje: string, readonly estado: number) {
    super(mensaje);
  }
}

/** Habla con el servidor. Todo fallo sale como ErrorApi con un mensaje que se puede mostrar. */
export async function api<T = void>(ruta: string, datos?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${ruta}`, datos === undefined ? { cache: 'no-store' } : {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos),
    });
  } catch {
    throw new ErrorApi('No hay conexión. Revisa tu internet e intenta otra vez.', 0);
  }
  if (!r.ok) {
    const cuerpo = (await r.json().catch(() => null)) as RespuestaError | null;
    throw new ErrorApi(cuerpo?.mensaje ?? 'El servidor no responde. Intenta en un momento.', r.status);
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}

export const mensajeDe = (e: unknown) => (e instanceof ErrorApi ? e.message : 'Algo falló. Intenta otra vez.');
