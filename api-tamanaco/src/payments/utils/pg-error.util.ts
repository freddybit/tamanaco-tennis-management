import {
  BadRequestException,
  ConflictException,
  HttpException,
  InternalServerErrorException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

export function mapPgError(error: unknown, fallbackMessage = 'Error de persistencia en la base de datos'): never {
  if (error instanceof HttpException) {
    throw error;
  }

  if (error instanceof QueryFailedError) {
    const driverErr = error.driverError as { code?: string; detail?: string; constraint?: string } | undefined;
    const code = driverErr?.code;
    const detail = driverErr?.detail ?? '';

    if (code === '23505') {
      throw new ConflictException(
        detail || 'Ya existe un registro con los mismos datos únicos.',
      );
    }

    if (
      code === '23503' ||
      code === '23502' ||
      code === '22P02' ||
      code === '23514' ||
      code === '22003'
    ) {
      throw new BadRequestException(
        detail || 'Los datos enviados violan una restricción de integridad.',
      );
    }
  }

  throw new InternalServerErrorException(fallbackMessage);
}
