import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import type { TournamentModality, TournamentStatus } from '../interfaces/tournament.interfaces';

export class UpdateTournamentDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tourName?: string;

  @IsOptional()
  @IsString()
  tourDescription?: string | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date | null;

  @IsOptional()
  @IsIn(['DRAFT', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
  status?: TournamentStatus;

  @IsOptional()
  @IsIn(['SINGLES', 'DOUBLES'])
  modality?: TournamentModality;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  defaultFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryKey?: number;
}
