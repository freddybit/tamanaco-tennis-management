import { IsIn, IsOptional, IsString } from 'class-validator';

export const STATEMENT_EXPORT_FORMATS = ['pdf', 'csv'] as const;

/**
 * Empty whitelist DTO so ValidationPipe (forbidNonWhitelisted: true) rejects
 * any injected playerKey, accountKey, profileKey, or accountNumber query params.
 */
export class SelfAccountQueryDto {}

export class StatementQueryDto {
  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;
}

export class StatementExportQueryDto extends StatementQueryDto {
  @IsIn(STATEMENT_EXPORT_FORMATS)
  format!: (typeof STATEMENT_EXPORT_FORMATS)[number];
}
