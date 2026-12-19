# Colca

El cuaderno de la bodega en el celular. Web en Next.js, servidor en NestJS y PostgreSQL.

**Estado: Fase 0, cimientos.** Se puede entrar con un correo de prueba, crear un negocio y cargar productos.
Todavía no hay ventas, cuentas reales ni publicación.

## Arrancar

Necesitas Node 24.11 o posterior, Git y Chrome. PostgreSQL no hace falta: se descarga con las dependencias.

```
npm install --global pnpm@12.30.1
pnpm install
pnpm dev
```

Abre http://localhost:3000. La primera vez se crea `.env` y la base en `.datos/`. Para empezar de cero, cierra
`pnpm dev` y borra `.datos/`.

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Base, servidor (puerto 4000) y web (3000), con recarga al guardar |
| `pnpm test` | Reglas y servidor, contra PostgreSQL real, en una base aparte |
| `pnpm e2e` | Recorrido en Chrome, en celular y computadora. Deja fotos en `apps/web/capturas/` |
| `pnpm verificar` | Todo lo anterior, más estilo, tipos y compilación. Se ejecuta solo antes de cada `git push` |

## Dónde está cada cosa

```
apps/web            pantallas (src/app), componentes (src/ui), colores (src/app/globals.css)
apps/api            src/modulos: un módulo por área; src/comun: acceso, base de datos y errores
                    prisma/migrations: las tablas
packages/reglas     dinero, permisos y textos. Sin base de datos ni red
packages/contratos  forma de los datos que cruzan entre web y servidor
scripts             encender y preparar la base
```

## Reglas que no se rompen

1. Dinero en céntimos enteros (`precioC`) y cantidades en milésimas.
2. Lo que crea una persona lleva un id hecho en el celular. Enviarlo varias veces deja un solo registro.
3. Toda tabla con `negocio_id` lleva seguridad por fila en su migración. Una prueba falla si falta.
4. En el servidor, los datos de un negocio se leen y escriben dentro de `base.enNegocio(...)`.
5. Toda ruta con `:negocioId` declara su permiso con `@Permiso(...)`. Sin él, responde con error.
6. Los datos del negocio no se borran: el servidor no tiene ese permiso en la base.
7. Una migración ya aplicada no se edita. Se agrega otra.
8. `DEV_LOGIN` nunca va en producción. El servidor no arranca si lo encuentra.

## Cambiar una tabla

1. Edita `apps/api/prisma/schema.prisma`.
2. Crea `apps/api/prisma/migrations/<fecha>_<nombre>/migration.sql`, con su política y sus permisos (`GRANT`).
3. `pnpm test` aplica la migración y avisa si no coincide con el esquema.

## Versiones fijadas

- **TypeScript 6.0:** las herramientas de estilo aún no aceptan la 7.
- **Prisma 7:** la 8 es candidata, aunque npm la ofrezca como la última.
- **ESLint 9:** los complementos de Next aún no aceptan la 10.
