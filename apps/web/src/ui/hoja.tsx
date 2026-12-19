'use client';
import { type ReactNode, useEffect, useId, useRef } from 'react';

/** Ventana que sube desde abajo en el celular y se centra en la computadora. Se monta abierta. */
export function Hoja({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); cerrar(); }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-tarjeta bg-tarjeta p-5 sm:m-auto sm:max-w-lg sm:rounded-tarjeta">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 id={id} className="text-2xl wrap-anywhere">{titulo}</h2>
        <button type="button" onClick={cerrar} className="-mt-1 -mr-2 min-h-11 shrink-0 px-2 font-medium text-primario">Cerrar</button>
      </div>
      {children}
    </dialog>
  );
}
