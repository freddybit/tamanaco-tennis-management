import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { TournamentsService } from '../services/tournaments.service';
import type { CreateTournamentDto } from '../dto/create-tournament.dto';
import type { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('tournaments')
export class TournamentsController {
  constructor(private readonly tournamentsService: TournamentsService) {}

  @RequirePermissions('tournaments:create')
  @Post()
  create(@Body() createTournamentDto: CreateTournamentDto) {
    return this.tournamentsService.create(createTournamentDto);
  }

  @RequirePermissions('tournaments:read')
  @Get()
  findAll() {
    return this.tournamentsService.findAll();
  }

  @RequirePermissions('tournaments:read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tournamentsService.findOne(+id);
  }

  @RequirePermissions('tournaments:update')
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateTournamentDto: UpdateTournamentDto) {
    return this.tournamentsService.update(+id, updateTournamentDto);
  }

  @RequirePermissions('tournaments:delete')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.tournamentsService.remove(+id);
  }
}
