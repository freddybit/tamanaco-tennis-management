import { Type } from 'class-transformer';
import { IsDate, IsInt, IsNumber, IsOptional, Min } from 'class-validator';

export class CreateParticipationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  playerKey?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  playerOneKey?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  playerTwoKey?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  tournamentAmount?: number;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date | null;
}
