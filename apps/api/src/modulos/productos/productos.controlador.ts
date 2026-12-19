import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  ajusteStock, edicionProducto, idDelCelular, importacion, type Movimiento, nuevoProducto, type Producto, type ResultadoImportacion,
} from '@colca/contratos';
import type { z } from 'zod';
import { type Acceso, ElAcceso, Permiso } from '../../comun/acceso.js';
import { Validar } from '../../comun/validar.js';
import { Productos } from './productos.js';

@Controller('negocios/:negocioId/productos')
export class ProductosControlador {
  constructor(private readonly productos: Productos) {}

  @Get()
  @Permiso('productos.ver')
  lista(@ElAcceso() a: Acceso): Promise<Producto[]> {
    return this.productos.lista(a);
  }

  @Post()
  @HttpCode(200)
  @Permiso('productos.editar')
  crear(@ElAcceso() a: Acceso, @Body(new Validar(nuevoProducto)) datos: z.output<typeof nuevoProducto>): Promise<Producto> {
    return this.productos.crear(a, datos);
  }

  @Post('importar')
  @HttpCode(200)
  @Permiso('productos.editar')
  importar(@ElAcceso() a: Acceso, @Body(new Validar(importacion)) datos: z.output<typeof importacion>): Promise<ResultadoImportacion> {
    return this.productos.importar(a, datos.filas);
  }

  @Put(':id')
  @Permiso('productos.editar')
  editar(@ElAcceso() a: Acceso, @Param('id', new Validar(idDelCelular)) id: string, @Body(new Validar(edicionProducto)) datos: z.output<typeof edicionProducto>): Promise<Producto> {
    return this.productos.editar(a, id, datos);
  }

  @Post(':id/ajustes')
  @HttpCode(200)
  @Permiso('stock.ajustar')
  ajustar(@ElAcceso() a: Acceso, @Param('id', new Validar(idDelCelular)) id: string, @Body(new Validar(ajusteStock)) datos: z.output<typeof ajusteStock>): Promise<Producto> {
    return this.productos.ajustar(a, id, datos);
  }

  @Get(':id/movimientos')
  @Permiso('stock.ajustar')
  kardex(@ElAcceso() a: Acceso, @Param('id', new Validar(idDelCelular)) id: string): Promise<Movimiento[]> {
    return this.productos.kardex(a, id);
  }
}
