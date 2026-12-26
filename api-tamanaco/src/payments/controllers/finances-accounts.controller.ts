import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { FinancesAccountsService } from '../services/finances-accounts.service';
import { UpdateFinanceAccountDto } from '../dto/update-finance-account.dto';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

@Controller('finances')
export class FinancesAccountsController {
  constructor(
    private readonly financesAccountsService: FinancesAccountsService,
  ) {}

  @RequirePermissions('payments:read')
  @Get('summary')
  async getSummary() {
    return await this.financesAccountsService.getSummary();
  }

  @RequireAnyPermission('payments:read_self', 'payments:read')
  @Get('my-account')
  async getMyAccount(@CurrentUser() user: AuthUserDto) {
    return await this.financesAccountsService.getMyAccount(user);
  }

  @RequirePermissions('payments:read')
  @Get('accounts')
  async listAccounts(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return await this.financesAccountsService.listAccounts({ status, search });
  }

  @RequireAnyPermission('payments:read', 'payments:read_self')
  @Get('accounts/player/:playerKey')
  async getAccountByPlayerKey(
    @Param('playerKey', ParseIntPipe) playerKey: number,
    @CurrentUser() user: AuthUserDto,
  ) {
    return await this.financesAccountsService.getAccountByPlayerKey(playerKey, user);
  }

  @RequirePermissions('payments:read')
  @Get('accounts/:accountKey/available-participations')
  async getAvailableParticipations(
    @Param('accountKey', ParseIntPipe) accountKey: number,
  ) {
    return await this.financesAccountsService.getAvailableParticipations(accountKey);
  }

  @RequirePermissions('payments:read')
  @Get('accounts/:accountKey')
  async getAccountById(@Param('accountKey', ParseIntPipe) accountKey: number) {
    return await this.financesAccountsService.getAccountById(accountKey);
  }

  @RequirePermissions('payments:update')
  @Patch('accounts/:accountKey')
  async updateAccount(
    @Param('accountKey', ParseIntPipe) accountKey: number,
    @Body() dto: UpdateFinanceAccountDto,
  ) {
    return await this.financesAccountsService.updateAccount(accountKey, dto);
  }
}
