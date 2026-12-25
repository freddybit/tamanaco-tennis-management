import { PartialType } from '@nestjs/mapped-types';
import { CreatePaymentDto } from './create-payment.dto';

export class UpdatePaymentDto {
    id?: number;
    name?: string;
    description?: string;
    price?: number;
    
}
