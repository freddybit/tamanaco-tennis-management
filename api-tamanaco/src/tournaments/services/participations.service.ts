import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Tournament } from '../entities/tournament.entity';
import { Participation } from '../entities/participation.entity';
import { Match } from '../entities/match.entity';
import { PlayerMatch } from '../entities/player-match.entity';
import { Double } from '../../players/entities/double.entity';
import { PlayerDouble } from '../../players/entities/player-double.entity';
import { Player } from '../../players/entities/player.entity';
import { Account } from '../../payments/entities/account.entity';
import { Charge } from '../../payments/entities/charge.entity';
import { PaymentAllocation } from '../../payments/entities/payment-allocation.entity';
import { FinancesLedgerService } from '../../payments/services/finances-ledger.service';
import { roundMoney, toCents } from '../../payments/utils/money.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import { CreateParticipationDto } from '../dto/create-participation.dto';
import {
  TERMINAL_MATCH_STATUSES,
  TournamentWarning,
} from '../interfaces/tournament.interfaces';
import {
  formatParticipationLabel,
  formatPlayerShortName,
  getPlayerRankingInCategory,
  latestDelinquencyStatus,
  latestMatchStatusName,
  splitDoublesFee,
} from '../utils/tournament-helpers.util';

@Injectable()
export class ParticipationsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ledgerService: FinancesLedgerService,
  ) {}

  private async findOrCreateDouble(
    manager: EntityManager,
    playerOneKey: number,
    playerTwoKey: number,
  ): Promise<Double> {
    const p1Doubles = await manager.find(PlayerDouble, {
      where: { player_profileKey: playerOneKey },
    });
    const p2DoubleIds = new Set(
      (await manager.find(PlayerDouble, { where: { player_profileKey: playerTwoKey } })).map(
        (pd) => pd.double_doubleKey,
      ),
    );

    const sharedDoubleId = p1Doubles.find((pd) => p2DoubleIds.has(pd.double_doubleKey))
      ?.double_doubleKey;

    if (sharedDoubleId) {
      const existing = await manager.findOne(Double, { where: { doubleKey: sharedDoubleId } });
      if (existing) return existing;
    }

    const createdDouble = await manager.save(Double, manager.create(Double, {}));
    await manager.save(PlayerDouble, [
      manager.create(PlayerDouble, {
        player_profileKey: playerOneKey,
        double_doubleKey: createdDouble.doubleKey,
      }),
      manager.create(PlayerDouble, {
        player_profileKey: playerTwoKey,
        double_doubleKey: createdDouble.doubleKey,
      }),
    ]);
    return createdDouble;
  }

  private async loadParticipationDetail(manager: EntityManager, partKey: number) {
    const p = await manager.findOne(Participation, {
      where: { partKey },
      relations: {
        tournament: true,
        player: {
          identityDocument: true,
          playerStatus: { status: true },
          playerTennisCategories: true,
        },
        double: {
          playerDoubles: {
            player: {
              identityDocument: true,
              playerStatus: { status: true },
              playerTennisCategories: true,
            },
          },
        },
        charges: true,
      },
    });
    if (!p) {
      throw new NotFoundException(`Inscripción #${partKey} no encontrada`);
    }

    const players = p.player
      ? [p.player]
      : (p.double?.playerDoubles ?? [])
          .map((pd) => pd.player)
          .filter((pl): pl is Player => Boolean(pl));

    return {
      partKey: p.partKey,
      tournament_tourKey: p.tournament_tourKey,
      tournamentAmount: roundMoney(p.tournamentAmount),
      startDate: p.startDate,
      endDate: p.endDate,
      player_profileKey: p.player_profileKey,
      double_doubleKey: p.double_doubleKey,
      label: formatParticipationLabel(p),
      players: players.map((pl) => ({
        profileKey: pl.profileKey,
        fullName: formatPlayerShortName(pl),
        docNumber: pl.identityDocument?.docNumber ?? null,
        delinquencyStatus: latestDelinquencyStatus(pl),
        rankingPosition: getPlayerRankingInCategory(pl, p.tournament.tennisCategory_catKey),
      })),
      charges: (p.charges ?? []).map((ch) => ({
        chargeKey: ch.chargeKey,
        account_accountKey: ch.account_accountKey,
        chargeAmount: roundMoney(ch.chargeAmount),
        paidAmount: roundMoney(ch.paidAmount),
        balanceRemaining: roundMoney(ch.balanceRemaining),
        chargeStatus: ch.chargeStatus,
      })),
    };
  }

  async findByTournament(tourKey: number) {
    const tournament = await this.dataSource.manager.findOne(Tournament, {
      where: { tourKey },
    });
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const list = await this.dataSource.manager.find(Participation, {
      where: { tournament_tourKey: tourKey },
      relations: {
        tournament: true,
        player: {
          identityDocument: true,
          playerStatus: { status: true },
          playerTennisCategories: true,
        },
        double: {
          playerDoubles: {
            player: {
              identityDocument: true,
              playerStatus: { status: true },
              playerTennisCategories: true,
            },
          },
        },
        charges: true,
      },
      order: { partKey: 'ASC' },
    });

    return list.map((p) => {
      const players = p.player
        ? [p.player]
        : (p.double?.playerDoubles ?? [])
            .map((pd) => pd.player)
            .filter((pl): pl is Player => Boolean(pl));

      return {
        partKey: p.partKey,
        tournament_tourKey: p.tournament_tourKey,
        tournamentAmount: roundMoney(p.tournamentAmount),
        startDate: p.startDate,
        endDate: p.endDate,
        player_profileKey: p.player_profileKey,
        double_doubleKey: p.double_doubleKey,
        label: formatParticipationLabel(p),
        players: players.map((pl) => ({
          profileKey: pl.profileKey,
          fullName: formatPlayerShortName(pl),
          docNumber: pl.identityDocument?.docNumber ?? null,
          delinquencyStatus: latestDelinquencyStatus(pl),
          rankingPosition: getPlayerRankingInCategory(pl, tournament.tennisCategory_catKey),
        })),
        charges: (p.charges ?? []).map((ch) => ({
          chargeKey: ch.chargeKey,
          account_accountKey: ch.account_accountKey,
          chargeAmount: roundMoney(ch.chargeAmount),
          paidAmount: roundMoney(ch.paidAmount),
          balanceRemaining: roundMoney(ch.balanceRemaining),
          chargeStatus: ch.chargeStatus,
        })),
      };
    });
  }

  async register(tourKey: number, dto: CreateParticipationDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const tournament = await queryRunner.manager.findOne(Tournament, {
        where: { tourKey },
      });
      if (!tournament) {
        throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
      }

      const isDoubles = tournament.modality === 'DOUBLES';
      const hasSingle = dto.playerKey != null;
      const hasDouble = dto.playerOneKey != null || dto.playerTwoKey != null;

      if (!isDoubles && (!hasSingle || hasDouble)) {
        throw new BadRequestException(
          'Este torneo es SINGLES: debes indicar únicamente playerKey.',
        );
      }
      if (isDoubles) {
        if (hasSingle || dto.playerOneKey == null || dto.playerTwoKey == null) {
          throw new BadRequestException(
            'Este torneo es DOUBLES: debes indicar playerOneKey y playerTwoKey.',
          );
        }
        if (dto.playerOneKey === dto.playerTwoKey) {
          throw new BadRequestException(
            'La pareja de dobles debe estar integrada por dos jugadores distintos.',
          );
        }
      }

      const targetPlayerKeys = isDoubles
        ? [dto.playerOneKey!, dto.playerTwoKey!]
        : [dto.playerKey!];

      const players: Player[] = [];
      for (const pk of targetPlayerKeys) {
        const player = await queryRunner.manager.findOne(Player, {
          where: { profileKey: pk },
          relations: { playerStatus: { status: true } },
        });
        if (!player) {
          throw new NotFoundException(`Jugador #${pk} no encontrado`);
        }
        players.push(player);
      }

      const warnings: TournamentWarning[] = [];
      for (const pl of players) {
        if (latestDelinquencyStatus(pl) === 'Moroso') {
          warnings.push({
            code: 'PLAYER_DELINQUENT',
            playerKey: pl.profileKey,
            playerName: formatPlayerShortName(pl),
            message: `${formatPlayerShortName(pl)} se encuentra en estado Moroso.`,
          });
        }
      }

      let playerProfileKey: number | null = null;
      let doubleDoubleKey: number | null = null;

      if (isDoubles) {
        const doubleEntity = await this.findOrCreateDouble(
          queryRunner.manager,
          players[0].profileKey,
          players[1].profileKey,
        );
        doubleDoubleKey = doubleEntity.doubleKey;

        const existing = await queryRunner.manager.findOne(Participation, {
          where: { tournament_tourKey: tourKey, double_doubleKey: doubleDoubleKey },
        });
        if (existing) {
          throw new ConflictException(
            'Esta pareja ya se encuentra inscrita en el torneo.',
          );
        }
      } else {
        playerProfileKey = players[0].profileKey;
        const existing = await queryRunner.manager.findOne(Participation, {
          where: { tournament_tourKey: tourKey, player_profileKey: playerProfileKey },
        });
        if (existing) {
          throw new ConflictException(
            'Este jugador ya se encuentra inscrito en el torneo.',
          );
        }
      }

      const amount = roundMoney(dto.tournamentAmount ?? tournament.defaultFee ?? 0);
      const savedParticipation = await queryRunner.manager.save(
        Participation,
        queryRunner.manager.create(Participation, {
          tournament_tourKey: tourKey,
          player_profileKey: playerProfileKey,
          double_doubleKey: doubleDoubleKey,
          tournamentAmount: amount,
          startDate: dto.startDate ?? new Date(),
          endDate: null,
        }),
      );

      const createdCharges: Charge[] = [];
      if (toCents(amount) > 0) {
        const accountsByPlayer = new Map<number, Account>();
        for (const pl of players) {
          const account = await queryRunner.manager.findOne(Account, {
            where: { player_profileKey: pl.profileKey },
          });
          if (!account) {
            throw new NotFoundException(
              `El jugador #${pl.profileKey} no tiene cuenta financiera asociada.`,
            );
          }
          accountsByPlayer.set(pl.profileKey, account);
        }

        // Lock accounts in ascending accountKey order to prevent PostgreSQL deadlocks
        const orderedAccountKeys = [...accountsByPlayer.values()]
          .map((a) => a.accountKey)
          .sort((a, b) => a - b);

        for (const accKey of orderedAccountKeys) {
          await this.ledgerService.lockAccount(queryRunner.manager, accKey);
        }

        const feeSplits = isDoubles ? splitDoublesFee(amount) : [amount];

        for (let i = 0; i < players.length; i++) {
          const splitAmount = feeSplits[i];
          if (toCents(splitAmount) <= 0) continue;

          const account = accountsByPlayer.get(players[i].profileKey)!;
          const charge = await queryRunner.manager.save(
            Charge,
            queryRunner.manager.create(Charge, {
              chargeAmount: splitAmount,
              chargeDate: new Date(),
              chargeStatus: 'PENDING',
              paidAmount: 0,
              balanceRemaining: splitAmount,
              currency: 'USD',
              product_productKey: null,
              participation_parKey: savedParticipation.partKey,
              account_accountKey: account.accountKey,
            }),
          );

          await this.ledgerService.applyAvailableCreditToCharge(
            queryRunner.manager,
            account.accountKey,
            charge,
          );
          await this.ledgerService.recalculateAccountAndPlayerStatus(
            queryRunner.manager,
            account.accountKey,
          );
          createdCharges.push(charge);
        }
      }

      const detail = await this.loadParticipationDetail(
        queryRunner.manager,
        savedParticipation.partKey,
      );

      await queryRunner.commitTransaction();

      return {
        participation: detail,
        charges: detail.charges.length > 0 ? detail.charges : createdCharges,
        warnings,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al registrar la inscripción en el torneo');
    } finally {
      await queryRunner.release();
    }
  }

  async remove(tourKey: number, parKey: number) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const participation = await queryRunner.manager.findOne(Participation, {
        where: { partKey: parKey, tournament_tourKey: tourKey },
        relations: { charges: true },
      });
      if (!participation) {
        throw new NotFoundException(
          `Inscripción #${parKey} no encontrada en el torneo #${tourKey}`,
        );
      }

      const matches = await queryRunner.manager.find(Match, {
        where: { tournamentStage: { tournament_tourKey: tourKey } },
        relations: { playerMatches: true, recordStatusMatches: { matchStatus: true } },
      });

      const involvesParticipation = (m: Match): boolean => {
        if (m.winnerParticipationKey === parKey) return true;
        return (m.playerMatches ?? []).some((pm) =>
          participation.player_profileKey != null
            ? pm.player_profileKey === participation.player_profileKey
            : pm.double_doubleKey === participation.double_doubleKey,
        );
      };

      const hasPlayedMatch = matches.some((m) => {
        if (!involvesParticipation(m)) return false;
        const st = latestMatchStatusName(m.recordStatusMatches);
        return TERMINAL_MATCH_STATUSES.has(st) && st !== 'BYE';
      });
      if (hasPlayedMatch) {
        throw new ConflictException(
          `La inscripción #${parKey} ya tiene partidos disputados y no puede eliminarse.`,
        );
      }

      // Clean up orphaned PlayerMatch slots & BYE winners in unplayed matches
      for (const m of matches) {
        if (!involvesParticipation(m)) continue;
        for (const pm of m.playerMatches ?? []) {
          const matchesEntity =
            participation.player_profileKey != null
              ? pm.player_profileKey === participation.player_profileKey
              : pm.double_doubleKey === participation.double_doubleKey;
          if (matchesEntity) {
            await queryRunner.manager.delete(PlayerMatch, {
              playerMatchKey: pm.playerMatchKey,
            });
          }
        }
        if (m.winnerParticipationKey === parKey) {
          m.winnerParticipationKey = null;
          await queryRunner.manager.save(Match, m);
        }
      }

      const affectedAccountKeys = [
        ...new Set((participation.charges ?? []).map((c) => c.account_accountKey)),
      ].sort((a, b) => a - b);

      for (const accKey of affectedAccountKeys) {
        await this.ledgerService.lockAccount(queryRunner.manager, accKey);
      }

      let reversedChargesCount = 0;
      for (const ch of participation.charges ?? []) {
        await queryRunner.manager.delete(PaymentAllocation, {
          charge_chargeKey: ch.chargeKey,
        });
        await queryRunner.manager.delete(Charge, { chargeKey: ch.chargeKey });
        reversedChargesCount += 1;
      }

      await queryRunner.manager.delete(Participation, { partKey: parKey });

      for (const accKey of affectedAccountKeys) {
        await this.ledgerService.recalculateAccountAndPlayerStatus(
          queryRunner.manager,
          accKey,
        );
      }

      await queryRunner.commitTransaction();

      return {
        message: `Inscripción #${parKey} eliminada exitosamente`,
        reversedChargesCount,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al eliminar la inscripción');
    } finally {
      await queryRunner.release();
    }
  }
}
