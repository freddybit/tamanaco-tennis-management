import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CreateParticipationDto } from '../dto/create-participation.dto';
import { ParticipationsService } from '../services/participations.service';

@Controller('tournaments/:id/participations')
export class ParticipationsController {
  constructor(private readonly participationsService: ParticipationsService) {}

  @RequirePermissions('tournaments:read')
  @Get()
  findByTournament(@Param('id', ParseIntPipe) tourKey: number) {
    return this.participationsService.findByTournament(tourKey);
  }

  @RequirePermissions('tournaments:create')
  @Post()
  register(
    @Param('id', ParseIntPipe) tourKey: number,
    @Body() dto: CreateParticipationDto,
  ) {
    return this.participationsService.register(tourKey, dto);
  }

  @RequirePermissions('tournaments:delete')
  @Delete(':parKey')
  remove(
    @Param('id', ParseIntPipe) tourKey: number,
    @Param('parKey', ParseIntPipe) parKey: number,
  ) {
    return this.participationsService.remove(tourKey, parKey);
  }
}
