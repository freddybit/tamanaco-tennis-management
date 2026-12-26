import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { EXPORT_TABLE_FORMATS } from './charges-query.dto';

export const PAYMENT_BADGES = ['USD', 'VES', 'EUR'] as const;

export class PaymentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  accountKey?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  paymentMethodKey?: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn(PAYMENT_BADGES)
  badge?: (typeof PAYMENT_BADGES)[number];

  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;
}

export class PaymentsExportQueryDto extends PaymentsQueryDto {
  @IsIn(EXPORT_TABLE_FORMATS)
  format!: (typeof EXPORT_TABLE_FORMATS)[number];
}
