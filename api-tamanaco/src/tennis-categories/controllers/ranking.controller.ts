import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { RankingService } from '../services/ranking.service';
import type { CreateRankingDto } from '../dto/create-ranking.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('ranking')
export class RankingController {
  private readonly rankingService: RankingService;

  constructor(rankingService: RankingService) {
    this.rankingService = rankingService;
  }

  @RequirePermissions('categories:create')
  @Post()
  async create(@Body() createRankingDto: CreateRankingDto) {
    return await this.rankingService.create(createRankingDto);
  }

  @RequirePermissions('categories:read')
  @Get()
  async findAll() {
    return this.rankingService.findAll();
  }

  @RequirePermissions('categories:read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.rankingService.findById(+id);
  }

  @RequirePermissions('categories:delete')
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.rankingService.delete(+id);
  }
}
