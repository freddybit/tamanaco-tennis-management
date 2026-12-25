import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateIdentityDocumentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  type!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  docNumber!: string;

  @IsOptional()
  @IsInt()
  Player_profileKey?: number;
}
