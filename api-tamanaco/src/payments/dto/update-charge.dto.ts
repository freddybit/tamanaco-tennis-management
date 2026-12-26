import { Type } from 'class-transformer';
import { IsDate, IsIn, IsNumber, IsOptional, IsPositive } from 'class-validator';

export class UpdateChargeDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  chargeAmount?: number;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  chargeDate?: Date;

  @IsOptional()
  @IsIn(['CANCELLED'])
  chargeStatus?: 'CANCELLED';
}
