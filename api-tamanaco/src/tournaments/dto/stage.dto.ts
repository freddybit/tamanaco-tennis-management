import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ALLOWED_TIEBREAKERS,
  type DoublesSeedingMode,
  type EntryType,
  type StageControlMode,
  type StageFormat,
  type StageLinkType,
  type StageStatus,
  type TiebreakerCriterion,
} from '../interfaces/tournament.interfaces';

export class StageConfigDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  groupCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roundsPerPair?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  advanceCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  bestRunnersUpCount?: number;

  @IsOptional()
  @IsBoolean()
  hasThirdPlaceMatch?: boolean;

  @IsOptional()
  @IsBoolean()
  includeConsolation?: boolean;

  @IsOptional()
  @IsIn(['SUM', 'AVG', 'MANUAL'])
  doublesSeedingMode?: DoublesSeedingMode;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pointsWin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pointsLoss?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pointsWalkoverWin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pointsWalkoverLoss?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pointsDraw?: number;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(ALLOWED_TIEBREAKERS, { each: true })
  tiebreakers?: TiebreakerCriterion[];
}

export class CreateStageDto {
  @IsString()
  @MaxLength(100)
  stageName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  tournamentStageType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  stageOrder?: number;

  @IsIn(['ROUND_ROBIN', 'SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'SWISS', 'CUSTOM'])
  format!: StageFormat;

  @IsOptional()
  @IsIn(['AUTO', 'SEMI_MANUAL', 'MANUAL'])
  controlMode?: StageControlMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  parentStageKey?: number | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => StageConfigDto)
  stageConfig?: StageConfigDto;
}

export class UpdateStageDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  stageName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  tournamentStageType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  stageOrder?: number;

  @IsOptional()
  @IsIn(['ROUND_ROBIN', 'SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'SWISS', 'CUSTOM'])
  format?: StageFormat;

  @IsOptional()
  @IsIn(['AUTO', 'SEMI_MANUAL', 'MANUAL'])
  controlMode?: StageControlMode;

  @IsOptional()
  @IsIn(['DRAFT', 'READY', 'IN_PROGRESS', 'COMPLETED'])
  status?: StageStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => StageConfigDto)
  stageConfig?: StageConfigDto;
}

export class CreateStageLinkDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceStageKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  targetStageKey!: number;

  @IsOptional()
  @IsIn(['QUALIFIERS', 'LOSERS', 'BEST_RUNNERS_UP', 'MANUAL'])
  linkType?: StageLinkType;

  @IsOptional()
  @IsObject()
  linkRule?: Record<string, any>;
}

export class StageParticipantItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  participationKey!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seedNumber?: number | null;

  @IsOptional()
  @IsIn(['RANKING_BYE', 'WILDCARD', 'QUALIFIED', 'MANUAL'])
  entryType?: EntryType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  manualSlot?: number | null;
}

export class AssignStageParticipantsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StageParticipantItemDto)
  participants!: StageParticipantItemDto[];
}

export class ApplyTemplateDto {
  @IsIn([
    'ROUND_ROBIN',
    'SINGLE_ELIMINATION',
    'GROUPS_TO_KNOCKOUT',
    'QUALY_TO_MAIN',
    'DOUBLE_ELIMINATION',
    'SWISS',
  ])
  template!:
    | 'ROUND_ROBIN'
    | 'SINGLE_ELIMINATION'
    | 'GROUPS_TO_KNOCKOUT'
    | 'QUALY_TO_MAIN'
    | 'DOUBLE_ELIMINATION'
    | 'SWISS';

  @IsOptional()
  @IsIn(['AUTO', 'SEMI_MANUAL', 'MANUAL'])
  controlMode?: StageControlMode;

  @IsOptional()
  @ValidateNested()
  @Type(() => StageConfigDto)
  stageConfig?: StageConfigDto;

  @IsOptional()
  @IsBoolean()
  assignAllParticipants?: boolean;
}

export class GenerateStageDto {
  @IsOptional()
  @IsBoolean()
  forceReset?: boolean;
}

export class SwapParticipantsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceStageKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceParticipationKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  targetStageKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  targetParticipationKey!: number;
}

export class CreateManualMatchDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roundNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  matchOrder?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  slot1ParticipationKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  slot2ParticipationKey?: number | null;

  @IsOptional()
  @IsBoolean()
  isBye?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  nextWinnerMatchKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  nextWinnerSlot?: 1 | 2 | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  nextLoserMatchKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  nextLoserSlot?: 1 | 2 | null;
}

export class UpdateManualMatchDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roundNumber?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  matchOrder?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  slot1ParticipationKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  slot2ParticipationKey?: number | null;

  @IsOptional()
  @IsBoolean()
  isBye?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  nextWinnerMatchKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  nextWinnerSlot?: 1 | 2 | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  nextLoserMatchKey?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  nextLoserSlot?: 1 | 2 | null;
}
