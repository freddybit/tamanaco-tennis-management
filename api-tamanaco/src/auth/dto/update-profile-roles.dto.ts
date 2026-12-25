import { ArrayNotEmpty, IsArray, IsString } from 'class-validator';

export class UpdateProfileRolesDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  roleNames!: string[];
}
