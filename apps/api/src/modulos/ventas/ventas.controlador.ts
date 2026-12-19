import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { anulacion, descarte, idDelCelular, nuevaVenta, type Venta, type VentasDelDia } from '@colca/contratos';
import { z } from 'zod';
import { type Acceso, ElAcceso, Permiso } from '../../comun/acceso.js';
import { Validar } from '../../comun/validar.js';
import { Ventas } from './ventas.js';

@Controller('negocios/:negocioId/ventas')
export class VentasControlador {
  constructor(private readonly ventas: Ventas) {}

  /** Quien solo vende ve sus propias ventas. */
  @Get()
  @Permiso('vender', 'ver.reportes')
  delDia(@ElAcceso() a: Acceso, @Query('dia', new Validar(z.iso.date('La fecha no es válida.'))) dia: string): Promise<VentasDelDia> {
    return this.ventas.delDia(a, dia);
  }

  @Post()
  @HttpCode(200)
  @Permiso('vender')
  registrar(@ElAcceso() a: Acceso, @Body(new Validar(nuevaVenta)) datos: z.output<typeof nuevaVenta>): Promise<Venta> {
    return this.ventas.registrar(a, datos);
  }

  @Post('descartar')
  @HttpCode(204)
  @Permiso('vender')
  descartar(@ElAcceso() a: Acceso, @Body(new Validar(descarte)) datos: z.output<typeof descarte>): Promise<void> {
    return this.ventas.descartar(a, datos);
  }

  @Post(':id/anular')
  @HttpCode(200)
  @Permiso('anular')
  anular(@ElAcceso() a: Acceso, @Param('id', new Validar(idDelCelular)) id: string, @Body(new Validar(anulacion)) datos: z.output<typeof anulacion>): Promise<Venta> {
    return this.ventas.anular(a, id, datos.motivo);
  }
}
