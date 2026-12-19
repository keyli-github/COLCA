'use client';
import { type FormEvent, useRef, useState } from 'react';
import { ErrorDeDato } from '@colca/reglas';
import { mensajeDe } from './api';

/** Envía un formulario una sola vez aunque se pulse dos, y guarda el mensaje si falla. */
export function useEnvio(enviar: (datos: FormData) => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false);

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    setError(null);
    try {
      await enviar(new FormData(e.currentTarget));
    } catch (fallo) {
      setError(fallo instanceof ErrorDeDato ? fallo.message : mensajeDe(fallo));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }
  return { alEnviar, enviando, error, limpiarError: () => setError(null) };
}
