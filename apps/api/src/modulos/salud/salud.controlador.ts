import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Publica } from '../../comun/acceso.js';
import { Base } from '../../comun/base.js';

@Controller('salud')
export class SaludControlador {
  constructor(private readonly base: Base) {}

  @Publica()
  @Get()
  async salud() {
    await this.base.global.$queryRaw`SELECT 1`.catch(() => {
      throw new ServiceUnavailableException('La base de datos no responde.');
    });
    return { bien: true };
  }
}
