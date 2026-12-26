import { IsEmail, IsInt, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';

export class CreateEmailDto {
  @IsEmail({}, { message: 'El correo electrónico debe tener un formato válido' })
  @IsNotEmpty({ message: 'El correo electrónico es obligatorio' })
  @MaxLength(255)
  address!: string;

  @IsOptional()
  @IsInt()
  Player_profileKey?: number | null;
}
