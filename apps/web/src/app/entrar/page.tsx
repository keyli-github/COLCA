'use client';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useEnvio } from '@/lib/envio';
import { olvidar } from '@/lib/local';
import { Aviso, Boton, Campo, Tarjeta } from '@/ui/basicos';
import { Centro } from '@/ui/sesion';

export default function Entrar() {
  const router = useRouter();
  const { alEnviar, enviando, error } = useEnvio(async (f) => {
    await api('/cuentas/entrar-prueba', { metodo: 'POST', datos: { correo: f.get('correo') } });
    await olvidar();
    router.push('/vender');
  });
  return (
    <Centro>
      <Tarjeta>
        <form onSubmit={alEnviar} className="grid gap-5">
          <h1 className="text-3xl">Inicia sesión</h1>
          <p className="text-suave">Entrada de prueba: basta un correo, sin contraseña.</p>
          <Campo etiqueta="Correo electrónico" name="correo" type="email" autoComplete="email" maxLength={200} />
          {error && <Aviso>{error}</Aviso>}
          <Boton type="submit" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</Boton>
        </form>
      </Tarjeta>
    </Centro>
  );
}
