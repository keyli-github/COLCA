'use client';
import type { Revision, Venta, VentasDelDia } from '@colca/contratos';
import { cantidad, diaLima, exigeMotivo, puede, soles, subtotal, total } from '@colca/reglas';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, mensajeDe } from '@/lib/api';
import { useEnvio } from '@/lib/envio';
import { local, type VentaPendiente } from '@/lib/local';
import { refrescarCatalogo, sincronizar } from '@/lib/ventas';
import { Aviso, Boton, Campo, Etiqueta, Tarjeta } from '@/ui/basicos';
import { Hoja } from '@/ui/hoja';
import { usePuesto } from '@/ui/marco';

const hora = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Lima' });
const QUE_PASO: Record<Revision['motivo'], string> = { precio: 'Se vendió con otro precio', producto: 'Producto que ya no está', hora: 'La hora del celular está mal', descartada: 'Venta descartada' };

export default function Ventas() {
  const { negocio, usuario } = usePuesto();
  const ruta = `/negocios/${negocio.id}`;
  const revisa = puede(negocio.rol, 'anular');
  const [dia, setDia] = useState(() => diaLima(new Date()));
  const [delDia, setDelDia] = useState<VentasDelDia | null>(null);
  const [revisiones, setRevisiones] = useState<Revision[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<Venta | null>(null);
  const [descartando, setDescartando] = useState<VentaPendiente | null>(null);
  const pendientes = useLiveQuery(() => local.salida.where({ negocioId: negocio.id }).toArray(), [negocio.id]);
  const porEnviar = pendientes?.length;

  const ultimo = useRef(0);
  const cargar = useCallback(async () => {
    const pedido = ++ultimo.current;
    try {
      const [d, r] = await Promise.all([api<VentasDelDia>(`${ruta}/ventas?dia=${dia}`), revisa ? api<Revision[]>(`${ruta}/revisiones`) : []]);
      if (pedido !== ultimo.current) return; // ya se pidió otro día
      setDelDia(d);
      setRevisiones(r);
      setError(null);
    } catch (e) {
      setError(mensajeDe(e));
    }
  }, [ruta, dia, revisa]);
  // Se repite cuando la cola cambia: lo recién enviado aparece en la lista.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de esperar al servidor.
  useEffect(() => { void cargar(); }, [cargar, porEnviar]);

  async function resolver(r: Revision) {
    try {
      await api(`${ruta}/revisiones/${r.id}/resolver`, { metodo: 'POST' });
      setRevisiones((l) => l.filter((x) => x.id !== r.id));
    } catch (e) {
      setError(mensajeDe(e));
    }
  }
  async function reintentar(p: VentaPendiente) {
    await local.salida.update(p.id, { rechazo: undefined, noAntesDe: 0 });
    await sincronizar(usuario.id).catch(() => {});
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <h1 className="text-3xl">Ventas</h1>
      {!!pendientes?.length && (
        <section className="grid gap-3" aria-labelledby="en-celular">
          <h2 id="en-celular" className="text-xl">En este celular</h2>
          {[...pendientes].sort((a, b) => b.venta.hecha.localeCompare(a.venta.hecha)).map((p) => (
            <Tarjeta key={p.id} className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <div><p className="text-lg font-semibold tabular-nums">{soles(total(p.venta.items))}</p><p className="text-sm text-suave">{hora(p.venta.hecha)}</p></div>
                {p.rechazo ? <Etiqueta tono="error">No se pudo enviar</Etiqueta> : <Etiqueta tono="atencion">Pendiente</Etiqueta>}
              </div>
              {p.rechazo && <p>{p.rechazo}</p>}
              {p.rechazo && p.usuarioId === usuario.id && (
                <div className="grid grid-cols-2 gap-2">
                  <Boton tipo="secundario" onClick={() => setDescartando(p)}>Descartar</Boton>
                  <Boton onClick={() => void reintentar(p)}>Reintentar</Boton>
                </div>
              )}
            </Tarjeta>
          ))}
        </section>
      )}
      {revisiones.length > 0 && (
        <section className="grid gap-3" aria-labelledby="por-revisar">
          <h2 id="por-revisar" className="text-xl">Por revisar ({revisiones.length})</h2>
          {revisiones.map((r) => (
            <Tarjeta key={r.id} className="grid gap-2">
              <h3 className="font-semibold">{QUE_PASO[r.motivo]}</h3>
              {r.detalle.map((d, n) => <p key={n} className="wrap-anywhere">{d}</p>)}
              <p className="text-sm text-suave wrap-anywhere">{r.persona} · {hora(r.creada)}</p>
              <Boton tipo="secundario" onClick={() => void resolver(r)}>Ya lo revisé</Boton>
            </Tarjeta>
          ))}
        </section>
      )}
      <section className="grid gap-3" aria-labelledby="del-dia">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="del-dia" className="text-xl">{puede(negocio.rol, 'ver.reportes') ? 'Ventas del día' : 'Mis ventas del día'}</h2>
            {delDia?.totalC !== undefined && <p className="text-2xl font-semibold tabular-nums">{soles(delDia.totalC)}</p>}
          </div>
          <label className="grid gap-1 text-sm text-suave">Día
            <input type="date" value={dia} max={diaLima(new Date())} onChange={(e) => { if (e.target.value) { setDelDia(null); setDia(e.target.value); } }}
              className="min-h-11 rounded-control border border-control bg-tarjeta px-3 text-base text-texto" />
          </label>
        </div>
        {error && <div className="grid gap-3"><Aviso tono="atencion">{error}</Aviso><Boton tipo="secundario" onClick={() => void cargar()}>Reintentar</Boton></div>}
        {!delDia && !error && <p role="status" className="text-suave">Cargando ventas…</p>}
        {delDia?.ventas.length === 0 && <Tarjeta className="text-center text-suave">No hay ventas guardadas ese día.</Tarjeta>}
        {!!delDia?.ventas.length && (
          <ul aria-label="Ventas guardadas" className="overflow-hidden rounded-tarjeta border border-borde bg-tarjeta">
            {delDia.ventas.map((v) => (
              <li key={v.id} className="border-b border-borde last:border-0">
                <details>
                  <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-3 px-5 py-3">
                    <span><span className={`text-lg font-semibold tabular-nums ${v.anulada ? 'line-through' : ''}`}>{soles(v.totalC)}</span>
                      <span className="block text-sm text-suave">{hora(v.hecha)} · <span className="capitalize">{v.metodo}</span></span></span>
                    {v.anulada ? <Etiqueta tono="error">Anulada</Etiqueta> : v.sinSenal && <Etiqueta tono="bien">Hecha sin señal</Etiqueta>}
                  </summary>
                  <div className="grid gap-3 px-5 pb-4">
                    <ul>{v.items.map((i, n) => (
                      <li key={n} className="flex justify-between gap-3 py-1"><span className="wrap-anywhere">{cantidad(i.cantidadMil, i.unidad)} · {i.nombre}</span><span className="tabular-nums">{soles(subtotal(i.cantidadMil, i.precioC))}</span></li>
                    ))}</ul>
                    <p className="text-sm text-suave wrap-anywhere">Vendió {v.vendedor}{v.motivoAnulacion && `. Anulada: ${v.motivoAnulacion}`}</p>
                    {revisa && !v.anulada && <Boton tipo="secundario" onClick={() => setAnulando(v)}>Anular venta</Boton>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
      {anulando && (
        <ConMotivo titulo={`Anular venta de ${soles(anulando.totalC)}`} texto="El stock vuelve al inventario. La venta queda en la lista como anulada." boton="Anular"
          opcional={!exigeMotivo(negocio.rol, 'anular')} cerrar={() => setAnulando(null)}
          hacer={async (motivo) => {
            await api(`${ruta}/ventas/${anulando.id}/anular`, { metodo: 'POST', datos: { motivo } });
            await Promise.all([cargar(), refrescarCatalogo(negocio.id).catch(() => {})]);
          }} />
      )}
      {descartando && (
        <ConMotivo titulo={`Descartar venta de ${soles(total(descartando.venta.items))}`} texto="No se guardará como venta. El dueño verá que la descartaste y por qué." boton="Descartar"
          cerrar={() => setDescartando(null)}
          hacer={async (motivo) => {
            await api(`${ruta}/ventas/descartar`, { metodo: 'POST', datos: { motivo, venta: { ...descartando.venta, sinSenal: true } } });
            await local.salida.delete(descartando.id);
            await refrescarCatalogo(negocio.id).catch(() => {});
          }} />
      )}
    </div>
  );
}

interface PropsMotivo { titulo: string; texto: string; boton: string; opcional?: boolean; cerrar: () => void; hacer: (motivo: string) => Promise<void> }

function ConMotivo({ titulo, texto, boton, opcional, cerrar, hacer }: PropsMotivo) {
  const { alEnviar, enviando, error } = useEnvio(async (f) => {
    await hacer(String(f.get('motivo')).trim());
    cerrar();
  });
  return (
    <Hoja titulo={titulo} cerrar={cerrar}>
      <form onSubmit={alEnviar} className="grid gap-4">
        <p>{texto}</p>
        <Campo etiqueta="Motivo" name="motivo" maxLength={200} autoComplete="off" opcional={opcional} autoFocus />
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" disabled={enviando}>{enviando ? 'Guardando…' : boton}</Boton>
      </form>
    </Hoja>
  );
}
