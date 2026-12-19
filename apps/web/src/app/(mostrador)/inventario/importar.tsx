'use client';
import { FILAS_POR_ENVIO, type Importacion, type ResultadoImportacion } from '@colca/contratos';
import { adivinarColumnas, CAMPOS, type Mapa, mejorHoja } from '@colca/reglas';
import { type ChangeEvent, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useEnvio } from '@/lib/envio';
import { type HojaLeida, leerArchivo, revisar } from '@/lib/excel';
import type { ProductoLocal } from '@/lib/local';
import { refrescarCatalogo } from '@/lib/ventas';
import { Aviso, Boton, Lista } from '@/ui/basicos';
import { Hoja } from '@/ui/hoja';
import { usePuesto } from '@/ui/marco';

interface Archivo { nombre: string; hojas: HojaLeida[]; hoja: HojaLeida; mapa: Mapa }

export function Importar({ yaHay, cerrar }: { yaHay: ProductoLocal[]; cerrar: (mensaje?: string) => void }) {
  const { negocio } = usePuesto();
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  // Los productos que había al abrir: si el catálogo se refresca a medio envío, la revisión no cambia.
  const [antes] = useState(yaHay);
  const revision = useMemo(() => archivo && revisar(archivo.hoja, archivo.mapa, antes), [archivo, antes]);

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const a = e.target.files?.[0];
    e.target.value = '';
    if (!a) return;
    setErrorArchivo(null);
    try {
      const hojas = await leerArchivo(a);
      const hoja = mejorHoja(hojas);
      if (!hoja) return setErrorArchivo('Ese archivo está vacío.');
      setArchivo({ nombre: a.name, hojas, hoja, mapa: adivinarColumnas(hoja.filas[0]!) });
    } catch (fallo) {
      setErrorArchivo(fallo instanceof Error ? fallo.message : 'No pudimos leer el archivo.');
    }
  }

  const { alEnviar, enviando, error } = useEnvio(async () => {
    const filas = revision!.validas;
    let creados = 0;
    // Si se corta a la mitad, repetir es seguro: cada producto lleva su id.
    for (let i = 0; i < filas.length; i += FILAS_POR_ENVIO) {
      const datos: Importacion = { filas: filas.slice(i, i + FILAS_POR_ENVIO) };
      creados += (await api<ResultadoImportacion>(`/negocios/${negocio.id}/productos/importar`, { metodo: 'POST', datos, espera: 60_000 })).creados;
    }
    await refrescarCatalogo(negocio.id).catch(() => {});
    cerrar(`${creados} ${creados === 1 ? 'producto agregado' : 'productos agregados'}.`);
  });

  const faltan = archivo && CAMPOS.some((c) => c.obligatorio && archivo.mapa[c.clave] < 0);
  return (
    <Hoja titulo="Subir productos desde Excel" cerrar={() => cerrar()}>
      <form onSubmit={alEnviar} className="grid gap-5">
        {!archivo && <p className="text-suave">Sirve tu archivo .xlsx o .csv tal como lo tienes. Necesita al menos el nombre y el precio.</p>}
        <label className="grid min-h-13 cursor-pointer place-items-center rounded-control border border-primario px-4 font-semibold text-primario focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-detalle hover:bg-primario-suave">
          {archivo ? 'Elegir otro archivo' : 'Elegir archivo'}
          <input type="file" accept=".xlsx,.csv" onChange={(e) => void elegir(e)} className="sr-only" />
        </label>
        {errorArchivo && <Aviso>{errorArchivo}</Aviso>}
        {archivo && revision && (
          <>
            <p className="wrap-anywhere"><strong>{archivo.nombre}</strong> · {revision.validas.length + revision.problemas.length} filas</p>
            {archivo.hojas.length > 1 && (
              <Lista etiqueta="Hoja" value={String(archivo.hojas.indexOf(archivo.hoja))} opciones={Object.fromEntries(archivo.hojas.map((h, i) => [String(i), h.nombre]))}
                onChange={(e) => { const hoja = archivo.hojas[Number(e.target.value)]!; setArchivo({ ...archivo, hoja, mapa: adivinarColumnas(hoja.filas[0] ?? []) }); }} />
            )}
            <fieldset className="grid grid-cols-2 items-end gap-3">
              <legend className="mb-2 font-semibold">Qué columna es cada dato</legend>
              {CAMPOS.map((c) => (
                <label key={c.clave} className="grid gap-1 text-sm">{c.nombre}
                  <select value={archivo.mapa[c.clave]} onChange={(e) => setArchivo({ ...archivo, mapa: { ...archivo.mapa, [c.clave]: Number(e.target.value) } })}
                    className="min-h-11 w-full min-w-0 rounded-control border border-control bg-tarjeta px-3 text-base">
                    <option value={-1}>No tengo</option>
                    {archivo.hoja.filas[0]?.map((t, i) => <option key={i} value={i}>{String(t ?? '') || `Columna ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </fieldset>
            {faltan ? <Aviso tono="atencion">Elige qué columna es el nombre y cuál el precio.</Aviso> : revision.problemas.length > 0 && (
              <details className="rounded-control bg-atencion-suave px-4 py-3 text-atencion">
                <summary className="cursor-pointer font-medium">{revision.problemas.length === 1 ? '1 fila no se subirá' : `${revision.problemas.length} filas no se subirán`}. Ver cuáles</summary>
                <ul className="mt-2 grid gap-1 text-sm">
                  {revision.problemas.slice(0, 200).map((p) => <li key={p.fila} className="wrap-anywhere">Fila {p.fila}{p.nombre && ` (${p.nombre})`}: {p.que}</li>)}
                </ul>
              </details>
            )}
            {error && <Aviso>{error}</Aviso>}
            <Boton type="submit" disabled={enviando || !!faltan || !revision.validas.length}>{enviando ? 'Subiendo…' : `Importar ${revision.validas.length} productos`}</Boton>
          </>
        )}
      </form>
    </Hoja>
  );
}
