import { IsInt, IsNumber, Min } from 'class-validator';

export class CreateStatsDto {
  @IsInt()
  @Min(0)
  matchesPlayed!: number;

  @IsInt()
  @Min(0)
  matchesWon!: number;

  @IsInt()
  @Min(0)
  matchesLost!: number;

  @IsNumber()
  @Min(0)
  averageMatchesWon!: number;

  @IsInt()
  @Min(0)
  setsWon!: number;

  @IsInt()
  @Min(0)
  setsLost!: number;

  @IsNumber()
  @Min(0)
  averageSetsWon!: number;

  @IsInt()
  @Min(0)
  gamesWon!: number;

  @IsInt()
  @Min(0)
  gamesLost!: number;

  @IsNumber()
  @Min(0)
  averageGamesWon!: number;
}
