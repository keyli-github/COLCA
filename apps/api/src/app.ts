import 'reflect-metadata';
import { type DynamicModule, type INestApplication, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Portero } from './comun/acceso.js';
import { Base, ENTORNO } from './comun/base.js';
import type { Entorno } from './comun/entorno.js';
import { FiltroDeErrores } from './comun/errores.js';
import { CuentasControlador } from './modulos/cuentas/cuentas.controlador.js';
import { Sesiones } from './modulos/cuentas/sesiones.js';
import { NegociosControlador } from './modulos/negocios/negocios.controlador.js';
import { Negocios } from './modulos/negocios/negocios.js';
import { ProductosControlador } from './modulos/productos/productos.controlador.js';
import { Productos } from './modulos/productos/productos.js';
import { RevisionesControlador } from './modulos/ventas/revisiones.controlador.js';
import { Revisiones } from './modulos/ventas/revisiones.js';
import { SaludControlador } from './modulos/salud/salud.controlador.js';
import { VentasControlador } from './modulos/ventas/ventas.controlador.js';
import { Ventas } from './modulos/ventas/ventas.js';

@Module({})
export class AppModule {
  static con(entorno: Entorno): DynamicModule {
    return {
      module: AppModule,
      controllers: [SaludControlador, CuentasControlador, NegociosControlador, ProductosControlador, VentasControlador, RevisionesControlador],
      providers: [
        { provide: ENTORNO, useValue: entorno },
        Base, Sesiones, Negocios, Productos, Ventas, Revisiones,
        { provide: APP_GUARD, useClass: Portero },
        { provide: APP_FILTER, useClass: FiltroDeErrores },
      ],
    };
  }
}

export async function crearApp(entorno: Entorno): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.con(entorno), { logger: ['error', 'warn'] });
  // Una importación lleva hasta 500 productos por envío.
  app.useBodyParser('json', { limit: '1mb' });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
