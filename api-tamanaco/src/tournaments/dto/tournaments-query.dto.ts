import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import type { TournamentModality, TournamentStatus } from '../interfaces/tournament.interfaces';

export class TournamentsQueryDto {
  @IsOptional()
  @IsIn(['DRAFT', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
  status?: TournamentStatus;

  @IsOptional()
  @IsIn(['SINGLES', 'DOUBLES'])
  modality?: TournamentModality;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryKey?: number;

  @IsOptional()
  @IsString()
  search?: string;
}
