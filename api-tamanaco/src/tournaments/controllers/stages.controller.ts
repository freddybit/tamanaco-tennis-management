import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import {
  ApplyTemplateDto,
  AssignStageParticipantsDto,
  CreateManualMatchDto,
  CreateStageDto,
  CreateStageLinkDto,
  GenerateStageDto,
  SwapParticipantsDto,
  UpdateManualMatchDto,
  UpdateStageDto,
} from '../dto/stage.dto';
import { StagesService } from '../services/stages.service';
import { StageEngineService } from '../services/stage-engine.service';
import { TemplateGeneratorService } from '../services/template-generator.service';

@Controller('tournaments/:tourKey')
export class StagesController {
  constructor(
    private readonly stagesService: StagesService,
    private readonly stageEngineService: StageEngineService,
    private readonly templateGeneratorService: TemplateGeneratorService,
  ) {}

  @RequirePermissions('tournaments:read')
  @Get('stages')
  getGraph(@Param('tourKey', ParseIntPipe) tourKey: number) {
    return this.stagesService.getTournamentGraph(tourKey);
  }

  @RequirePermissions('tournaments:create')
  @Post('templates/apply')
  applyTemplate(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Body() dto: ApplyTemplateDto,
  ) {
    return this.templateGeneratorService.applyTemplate(tourKey, dto);
  }

  @RequirePermissions('tournaments:create')
  @Post('stages')
  createStage(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Body() dto: CreateStageDto,
  ) {
    return this.stagesService.createStage(tourKey, dto);
  }

  @RequirePermissions('tournaments:create')
  @Post('stages/links')
  createLink(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Body() dto: CreateStageLinkDto,
  ) {
    return this.stagesService.createLink(tourKey, dto);
  }

  @RequirePermissions('tournaments:delete')
  @Delete('stages/links/:linkKey')
  deleteLink(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('linkKey', ParseIntPipe) linkKey: number,
  ) {
    return this.stagesService.deleteLink(tourKey, linkKey);
  }

  @RequirePermissions('tournaments:update')
  @Patch('stages/:stageKey')
  updateStage(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: UpdateStageDto,
  ) {
    return this.stagesService.updateStage(tourKey, stageKey, dto);
  }

  @RequirePermissions('tournaments:delete')
  @Delete('stages/:stageKey')
  deleteStage(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
  ) {
    return this.stagesService.deleteStage(tourKey, stageKey);
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/participants')
  assignParticipants(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: AssignStageParticipantsDto,
  ) {
    return this.stagesService.assignParticipants(tourKey, stageKey, dto);
  }

  @RequirePermissions('tournaments:update')
  @Delete('stages/:stageKey/participants/:parKey')
  removeParticipant(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Param('parKey', ParseIntPipe) parKey: number,
  ) {
    return this.stagesService.removeParticipant(tourKey, stageKey, parKey);
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/generate')
  generate(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: GenerateStageDto,
  ) {
    return this.stageEngineService.generate(tourKey, stageKey, Boolean(dto?.forceReset));
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/confirm')
  confirm(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
  ) {
    return this.stageEngineService.confirmStage(tourKey, stageKey);
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/swap')
  swap(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) _stageKey: number,
    @Body() dto: SwapParticipantsDto,
  ) {
    return this.stageEngineService.swapParticipants(tourKey, dto);
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/swiss/next-round')
  swissNextRound(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
  ) {
    return this.stageEngineService.generateSwissNextRound(tourKey, stageKey);
  }

  @RequirePermissions('matches:create')
  @Post('stages/:stageKey/matches')
  createManualMatch(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: CreateManualMatchDto,
  ) {
    return this.stagesService.createManualMatch(tourKey, stageKey, dto);
  }

  @RequirePermissions('matches:update')
  @Patch('stages/:stageKey/matches/:matchKey')
  updateManualMatch(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Param('matchKey', ParseIntPipe) matchKey: number,
    @Body() dto: UpdateManualMatchDto,
  ) {
    return this.stagesService.updateManualMatch(tourKey, stageKey, matchKey, dto);
  }

  @RequirePermissions('matches:delete')
  @Delete('stages/:stageKey/matches/:matchKey')
  deleteManualMatch(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Param('matchKey', ParseIntPipe) matchKey: number,
  ) {
    return this.stagesService.deleteManualMatch(tourKey, stageKey, matchKey);
  }
}
