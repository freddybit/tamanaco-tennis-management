import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  ForbiddenException,
} from '@nestjs/common';
import { PlayersService } from '../services/players.service';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @RequirePermissions('players:create')
  @Post()
  create(@Body() createPlayerDto: CreatePlayerDto) {
    return this.playersService.create(createPlayerDto);
  }

  @RequirePermissions('players:read')
  @Get()
  findAll() {
    return this.playersService.findAll();
  }

  @RequirePermissions('players:read')
  @Get('details')
  findAllWithRelations() {
    return this.playersService.findAllWithRelations();
  }

  @RequireAnyPermission('players:read', 'players:read_self')
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUserDto,
  ) {
    if (
      user &&
      !user.permissions.includes('players:read') &&
      user.playerKey !== id
    ) {
      throw new ForbiddenException(
        'Solo puedes consultar tu propia ficha de jugador.',
      );
    }
    return this.playersService.findById(id);
  }

  @RequirePermissions('players:update')
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updatePlayerDto: UpdatePlayerDto,
  ) {
    return this.playersService.update(id, updatePlayerDto);
  }

  @RequirePermissions('players:delete')
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.playersService.deleteById(id);
  }
}
