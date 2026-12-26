import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentMethodRepository } from '../repositories/payment-method.repository';
import { CreatePaymentMethodDto } from '../dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from '../dto/update-payment-method.dto';
import { PaymentMethod } from '../entities/payment-method.entity';
import { mapPgError } from '../utils/pg-error.util';

@Injectable()
export class PaymentMethodService {
  constructor(
    private readonly paymentMethodRepository: PaymentMethodRepository,
  ) {}

  async create(dto: CreatePaymentMethodDto): Promise<PaymentMethod> {
    const normalizedName = dto.typeMethod.trim();
    const existing = await this.paymentMethodRepository.findByName(normalizedName);
    if (existing) {
      throw new ConflictException(`El método de pago "${normalizedName}" ya existe.`);
    }

    try {
      return await this.paymentMethodRepository.create(
        new PaymentMethod({ typeMethod: normalizedName }),
      );
    } catch (error) {
      mapPgError(error, 'Error al crear el método de pago');
    }
  }

  async findAll(): Promise<PaymentMethod[]> {
    return await this.paymentMethodRepository.findAll();
  }

  async findOne(payMetKey: number): Promise<PaymentMethod> {
    const method = await this.paymentMethodRepository.findById(payMetKey);
    if (!method) {
      throw new NotFoundException(`Método de pago #${payMetKey} no encontrado`);
    }
    return method;
  }

  async update(payMetKey: number, dto: UpdatePaymentMethodDto): Promise<PaymentMethod> {
    const method = await this.paymentMethodRepository.findById(payMetKey);
    if (!method) {
      throw new NotFoundException(`Método de pago #${payMetKey} no encontrado`);
    }

    if (dto.typeMethod !== undefined) {
      if (dto.typeMethod === null || !dto.typeMethod.trim()) {
        throw new BadRequestException('El nombre del método de pago no puede ser vacío ni nulo.');
      }
      const normalizedName = dto.typeMethod.trim();
      const duplicate = await this.paymentMethodRepository.findByName(normalizedName);
      if (duplicate && duplicate.payMetKey !== payMetKey) {
        throw new ConflictException(`El método de pago "${normalizedName}" ya existe.`);
      }
      method.typeMethod = normalizedName;
    }

    try {
      return await this.paymentMethodRepository.update(method);
    } catch (error) {
      mapPgError(error, 'Error al actualizar el método de pago');
    }
  }

  async delete(payMetKey: number): Promise<{ message: string }> {
    const method = await this.paymentMethodRepository.findById(payMetKey);
    if (!method) {
      throw new NotFoundException(`Método de pago #${payMetKey} no encontrado`);
    }
    if (method.payments && method.payments.length > 0) {
      throw new ConflictException(
        `No se puede eliminar el método de pago #${payMetKey} porque tiene ${method.payments.length} pago(s) asociado(s).`,
      );
    }
    await this.paymentMethodRepository.deleteById(payMetKey);
    return { message: `Método de pago #${payMetKey} eliminado exitosamente` };
  }
}
