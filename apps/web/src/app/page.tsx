import Link from 'next/link';
import { estiloBoton } from '@/ui/basicos';
import { Marca } from '@/ui/marca';

export default function Portada() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-4 py-10">
      <Marca />
      <h1 className="text-4xl leading-tight">El cuaderno de tu bodega, en el celular</h1>
      <p className="text-lg text-suave">Colca está en construcción. Ya puedes crear un negocio de prueba, cargar tus productos y vender, también sin señal.</p>
      <Link href="/entrar" className={estiloBoton()}>Entrar</Link>
    </main>
  );
}
