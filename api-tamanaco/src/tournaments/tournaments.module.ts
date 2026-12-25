import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TournamentsService } from './services/tournaments.service';
import { TournamentsController } from './controllers/tournaments.controller';
import { Participation } from './entities/participation.entity';
import { Tournament } from './entities/tournament.entity';
import { TournamentRepository } from './repositories/tournament.repository';
import { TournamentStage } from './entities/tournament-stage.entity';
import { StageParticipation } from './entities/stage-participation';
import { Match } from './entities/match.entity';
import { MatchStatus } from './entities/match-status.entity';
import { RecordStatusMatch } from './entities/record-status-match.entity';
import { Set } from './entities/set.entity';
import { PlayerMatch } from './entities/player-match.entity';
import { PitchMatch } from './entities/pitch-match.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tournament,
      Participation,
      TournamentStage,
      StageParticipation,
      Match,
      MatchStatus,
      RecordStatusMatch,
      Set,
      PlayerMatch,
      PitchMatch,
    ]),
  ],
  controllers: [TournamentsController],
  providers: [TournamentsService, TournamentRepository],
})
export class TournamentsModule {}
  