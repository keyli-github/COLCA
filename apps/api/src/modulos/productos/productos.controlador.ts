import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { nuevoProducto, type Producto } from '@colca/contratos';
import type { z } from 'zod';
import { type Acceso, ElAcceso, Permiso } from '../../comun/acceso.js';
import { Validar } from '../../comun/validar.js';
import { Productos } from './productos.js';

@Controller('negocios/:negocioId/productos')
export class ProductosControlador {
  constructor(private readonly productos: Productos) {}

  @Get()
  @Permiso('productos.ver')
  lista(@ElAcceso() acceso: Acceso): Promise<Producto[]> {
    return this.productos.lista(acceso);
  }

  @Post()
  @HttpCode(200)
  @Permiso('productos.editar')
  crear(@ElAcceso() acceso: Acceso, @Body(new Validar(nuevoProducto)) datos: z.output<typeof nuevoProducto>): Promise<Producto> {
    return this.productos.crear(acceso, datos);
  }
}
