'use client';
import type { Negocio } from '@colca/contratos';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useEnvio } from '@/lib/envio';
import { Aviso, Boton, Campo, Lista, Opcion, Tarjeta } from '@/ui/basicos';
import { Centro, ConSesion } from '@/ui/sesion';

export default function Pagina() {
  return <ConSesion>{() => <ConfigurarNegocio />}</ConSesion>;
}

function ConfigurarNegocio() {
  const router = useRouter();
  // El mismo id en cada intento: si la respuesta se pierde y se reenvía, no se crean dos negocios.
  const [id] = useState(() => crypto.randomUUID());
  const { alEnviar, enviando, error } = useEnvio(async (f) => {
    await api<Negocio>('/negocios', { metodo: 'POST', datos: {
      id, nombre: f.get('nombre'), ciudad: f.get('ciudad') || null, rubro: f.get('rubro'), modo: f.get('modo'), metodos: f.getAll('metodos'),
    } });
    router.replace('/vender');
  });
  return (
    <Centro>
      <Tarjeta>
        <form onSubmit={alEnviar} className="grid gap-5">
          <h1 className="text-3xl">Configura tu negocio</h1>
          <Campo etiqueta="Nombre del negocio" name="nombre" maxLength={80} autoComplete="organization" />
          <Campo etiqueta="Ciudad" name="ciudad" maxLength={80} opcional />
          <Lista etiqueta="Rubro" name="rubro" opciones={{ bodega: 'Bodega', minimarket: 'Minimarket' }} />
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 font-medium">Métodos de pago</legend>
            <Opcion type="checkbox" name="metodos" value="efectivo" defaultChecked>Efectivo</Opcion>
            <Opcion type="checkbox" name="metodos" value="yape" defaultChecked>Yape</Opcion>
            <Opcion type="checkbox" name="metodos" value="plin" defaultChecked>Plin</Opcion>
            <Opcion type="checkbox" name="metodos" value="tarjeta">Tarjeta</Opcion>
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-1.5 font-medium">Modo de gestión</legend>
            <Opcion type="radio" name="modo" value="simple" defaultChecked>Simple</Opcion>
            <Opcion type="radio" name="modo" value="avanzado">Avanzado</Opcion>
          </fieldset>
          {error && <Aviso>{error}</Aviso>}
          <Boton type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Continuar'}</Boton>
        </form>
      </Tarjeta>
    </Centro>
  );
}
