import type { ComponentProps, ReactNode } from 'react';

const BOTON = 'inline-flex min-h-13 items-center justify-center gap-2 rounded-control px-5 text-center font-semibold transition-colors duration-150 disabled:opacity-60';
const ESTILO = {
  primario: 'bg-primario text-tarjeta hover:bg-primario-fuerte active:bg-primario-fuerte',
  secundario: 'border border-primario bg-tarjeta text-primario hover:bg-primario-suave active:bg-primario-suave',
};
export const estiloBoton = (tipo: keyof typeof ESTILO = 'primario') => `${BOTON} ${ESTILO[tipo]}`;

export function Boton({ tipo = 'primario', className = '', ...resto }: Omit<ComponentProps<'button'>, 'type'> & { tipo?: keyof typeof ESTILO; type?: 'submit' | 'button' }) {
  return <button type="button" {...resto} className={`${estiloBoton(tipo)} ${className}`} />;
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-tarjeta border border-borde bg-tarjeta p-5 ${className}`}>{children}</div>;
}

const CONTROL = 'min-h-12 w-full rounded-control border border-control bg-tarjeta px-4 text-base';

/** La etiqueta envuelve al control: tocar el texto también lo enfoca. */
export function Campo({ etiqueta, opcional, ...resto }: ComponentProps<'input'> & { etiqueta: string; opcional?: boolean }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-medium">{etiqueta}{opcional && <span className="font-normal text-suave"> (opcional)</span>}</span>
      <input {...resto} required={!opcional} className={CONTROL} />
    </label>
  );
}

export function Lista({ etiqueta, opciones, ...resto }: ComponentProps<'select'> & { etiqueta: string; opciones: Record<string, string> }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-medium">{etiqueta}</span>
      <select {...resto} className={CONTROL}>
        {Object.entries(opciones).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
      </select>
    </label>
  );
}

/** Opción de casilla o de círculo, con toda la fila tocable. */
export function Opcion({ children, ...resto }: ComponentProps<'input'> & { type: 'checkbox' | 'radio' }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-borde bg-tarjeta px-4 has-checked:border-primario has-checked:bg-primario-suave">
      <input {...resto} className="size-5 accent-primario" />
      <span>{children}</span>
    </label>
  );
}

const TONO = {
  bien: 'bg-bien-suave text-bien',
  atencion: 'bg-atencion-suave text-atencion',
  error: 'bg-error-suave text-error',
};
/** Los errores interrumpen al lector de pantalla; los demás esperan su turno. */
export function Aviso({ tono = 'error', children }: { tono?: keyof typeof TONO; children: ReactNode }) {
  return <div role={tono === 'error' ? 'alert' : 'status'} className={`rounded-control px-4 py-3 ${TONO[tono]}`}>{children}</div>;
}

export function Etiqueta({ tono, children }: { tono: keyof typeof TONO; children: ReactNode }) {
  return <span className={`rounded-full px-2.5 py-1 text-sm font-medium whitespace-nowrap ${TONO[tono]}`}>{children}</span>;
}
