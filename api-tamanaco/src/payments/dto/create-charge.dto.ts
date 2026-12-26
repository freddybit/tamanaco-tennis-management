import { Type } from 'class-transformer';
import { IsDate, IsInt, IsNumber, IsOptional, IsPositive, Min } from 'class-validator';

export class CreateChargeDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  account_accountKey!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  product_productKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  participation_parKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  chargeAmount?: number;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  chargeDate?: Date;
}
