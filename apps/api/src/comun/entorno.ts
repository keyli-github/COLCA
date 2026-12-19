import { z } from 'zod';

const forma = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  DEV_LOGIN: z.string().optional().transform((v) => v === '1'),
});
export type Entorno = z.infer<typeof forma>;

export function leerEntorno(variables: Record<string, string | undefined>): Entorno {
  const r = forma.safeParse(variables);
  if (!r.success) throw new Error(`Variables de entorno incorrectas: ${r.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  if (r.data.NODE_ENV === 'production' && r.data.DEV_LOGIN) {
    throw new Error('DEV_LOGIN permite entrar sin clave y no puede estar activo en producción.');
  }
  return r.data;
}
