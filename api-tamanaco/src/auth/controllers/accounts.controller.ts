import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { AccountsService } from '../services/accounts.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileRolesDto } from '../dto/update-profile-roles.dto';
import { RequirePermissions } from '../decorators/require-permissions.decorator';
import type {
  AccountProfileDto,
  RoleWithPermissionsDto,
} from '../interfaces/auth.interfaces';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @RequirePermissions('accounts:read')
  @Get('profiles')
  async listProfiles(): Promise<AccountProfileDto[]> {
    return this.accountsService.listProfiles();
  }

  @RequirePermissions('accounts:read')
  @Get('roles')
  async listRoles(): Promise<RoleWithPermissionsDto[]> {
    return this.accountsService.listRoles();
  }

  @RequirePermissions('accounts:manage')
  @Post('profiles')
  async createProfile(@Body() dto: CreateProfileDto): Promise<AccountProfileDto> {
    return this.accountsService.createProfile(dto);
  }

  @RequirePermissions('accounts:manage')
  @Put('profiles/:profileKey/roles')
  async updateProfileRoles(
    @Param('profileKey', ParseIntPipe) profileKey: number,
    @Body() dto: UpdateProfileRolesDto,
  ): Promise<AccountProfileDto> {
    return this.accountsService.updateProfileRoles(profileKey, dto);
  }
}
