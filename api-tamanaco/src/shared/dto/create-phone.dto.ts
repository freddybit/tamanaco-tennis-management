import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreatePhoneDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  areaCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  operatorCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phoneNumber!: string;

  @IsOptional()
  @IsInt()
  Player_profileKey?: number;
}
