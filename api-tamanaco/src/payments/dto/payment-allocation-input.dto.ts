import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsPositive, Min } from 'class-validator';

export class PaymentAllocationInputDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  chargeKey!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amountApplied!: number;
}
