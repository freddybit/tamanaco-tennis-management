import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

export class SetScoreInputDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  setNumber!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  gamesPlayerOne!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  gamesPlayerTwo!: number;

  @IsOptional()
  @IsBoolean()
  tieBreak?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tiePlayerOne?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tiePlayerTwo?: number | null;

  @IsOptional()
  @IsBoolean()
  superTieBreak?: boolean;
}

export class RecordMatchResultDto {
  @IsIn(['COMPLETED', 'WALKOVER', 'RETIRED'])
  status!: 'COMPLETED' | 'WALKOVER' | 'RETIRED';

  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  winnerSlot?: 1 | 2;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SetScoreInputDto)
  sets?: SetScoreInputDto[];
}

export class UpdateMatchStatusDto {
  @IsIn(['PENDING', 'IN_PROGRESS', 'CANCELLED'])
  status!: 'PENDING' | 'IN_PROGRESS' | 'CANCELLED';
}

export class ManualTiebreakItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  participationKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  rank!: number;
}

export class ManualTiebreakDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ManualTiebreakItemDto)
  rankings!: ManualTiebreakItemDto[];
}

export class PromoteStageDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  targetStageKey!: number;

  @IsOptional()
  @IsBoolean()
  autoGenerate?: boolean;
}
