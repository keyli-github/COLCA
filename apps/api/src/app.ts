import 'reflect-metadata';
import { type DynamicModule, type INestApplication, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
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
import { SaludControlador } from './modulos/salud/salud.controlador.js';

@Module({})
export class AppModule {
  static con(entorno: Entorno): DynamicModule {
    return {
      module: AppModule,
      controllers: [SaludControlador, CuentasControlador, NegociosControlador, ProductosControlador],
      providers: [
        { provide: ENTORNO, useValue: entorno },
        Base, Sesiones, Negocios, Productos,
        { provide: APP_GUARD, useClass: Portero },
        { provide: APP_FILTER, useClass: FiltroDeErrores },
      ],
    };
  }
}

export async function crearApp(entorno: Entorno): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.con(entorno), { logger: ['error', 'warn'] });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
