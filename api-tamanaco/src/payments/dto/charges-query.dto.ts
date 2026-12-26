import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export const CHARGE_STATUSES = ['PENDING', 'PARTIAL', 'PAID', 'CANCELLED'] as const;
export const CHARGE_ORIGINS = ['product', 'participation', 'singles', 'doubles'] as const;
export const EXPORT_TABLE_FORMATS = ['csv', 'xlsx'] as const;

export class ChargesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  accountKey?: number;

  @IsOptional()
  @IsIn(CHARGE_STATUSES)
  chargeStatus?: (typeof CHARGE_STATUSES)[number];

  @IsOptional()
  @IsIn(CHARGE_ORIGINS)
  origin?: (typeof CHARGE_ORIGINS)[number];

  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;
}

export class ChargesExportQueryDto extends ChargesQueryDto {
  @IsIn(EXPORT_TABLE_FORMATS)
  format!: (typeof EXPORT_TABLE_FORMATS)[number];
}
