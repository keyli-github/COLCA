'use client';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { Marco } from '@/ui/marco';
import { ConSesion } from '@/ui/sesion';

export default function Mostrador({ children }: { children: ReactNode }) {
  return (
    <ConSesion>
      {(s) => (s.negocios[0] ? <Marco negocio={s.negocios[0]} usuario={s.usuario}>{children}</Marco> : <IrAConfigurar />)}
    </ConSesion>
  );
}

function IrAConfigurar() {
  const router = useRouter();
  useEffect(() => router.replace('/negocio'), [router]);
  return null;
}
