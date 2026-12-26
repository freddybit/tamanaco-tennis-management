import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import {
  ManualTiebreakDto,
  PromoteStageDto,
  RecordMatchResultDto,
  UpdateMatchStatusDto,
} from '../dto/match-result.dto';
import { MatchesService } from '../services/matches.service';
import { StandingsService } from '../services/standings.service';
import { ProgressionService } from '../services/progression.service';

@Controller('tournaments/:tourKey')
export class MatchesController {
  constructor(
    private readonly matchesService: MatchesService,
    private readonly standingsService: StandingsService,
    private readonly progressionService: ProgressionService,
  ) {}

  @RequirePermissions('matches:update')
  @Put('matches/:matchKey/result')
  recordResult(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('matchKey', ParseIntPipe) matchKey: number,
    @Body() dto: RecordMatchResultDto,
  ) {
    return this.matchesService.recordResult(tourKey, matchKey, dto);
  }

  @RequirePermissions('matches:update')
  @Patch('matches/:matchKey/status')
  updateStatus(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('matchKey', ParseIntPipe) matchKey: number,
    @Body() dto: UpdateMatchStatusDto,
  ) {
    return this.matchesService.updateStatus(tourKey, matchKey, dto);
  }

  @RequirePermissions('tournaments:read')
  @Get('stages/:stageKey/standings')
  getStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
  ) {
    return this.standingsService.getStageStandings(tourKey, stageKey);
  }

  @RequirePermissions('tournaments:update')
  @Patch('stages/:stageKey/manual-tiebreak')
  setManualTiebreak(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: ManualTiebreakDto,
  ) {
    return this.standingsService.setManualTiebreak(tourKey, stageKey, dto);
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/promote')
  promote(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: PromoteStageDto,
  ) {
    return this.progressionService.promoteStage(
      tourKey,
      stageKey,
      dto.targetStageKey,
      Boolean(dto.autoGenerate),
    );
  }
}
