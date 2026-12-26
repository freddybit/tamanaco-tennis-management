import { Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateEmailDto } from '../../shared/dto/create-email.dto';
import { CreateIdentityDocumentDto } from '../../shared/dto/create-identity-document.dto';
import { CreatePhoneDto } from '../../shared/dto/create-phone.dto';
import { CreateStatsDto } from '../../shared/dto/create-stats.dto';

export class CreatePlayerDto {
  @IsString()
  @IsNotEmpty({ message: 'El primer nombre es obligatorio' })
  @MaxLength(50)
  firstName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  secondName?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'El primer apellido es obligatorio' })
  @MaxLength(50)
  firstLastname!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  secondLastname?: string | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  birthday?: Date | null;

  @IsString()
  @IsNotEmpty({ message: 'El sexo es obligatorio' })
  @MaxLength(10)
  sex!: string;

  @Type(() => Number)
  @IsInt({ message: 'place_placeKey debe ser un entero válido' })
  place_placeKey!: number;

  @IsOptional()
  @IsString()
  photoOne?: string | null;

  @IsOptional()
  @IsString()
  photoTwo?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateStatsDto)
  stats?: CreateStatsDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateIdentityDocumentDto)
  identityDocuments?: CreateIdentityDocumentDto | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEmailDto)
  emails?: CreateEmailDto[] | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePhoneDto)
  phones?: CreatePhoneDto[] | null;

  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  tennisCategoriesKeys?: number[] | null;

  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  clubsKeys?: number[] | null;
}
