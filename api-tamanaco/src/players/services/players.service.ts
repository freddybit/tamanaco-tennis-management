import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { PlayerRepository } from '../repositories/player.repository';
import { Player } from '../entities/player.entity';
import { IdentityDocumentService } from '../../shared/services/identity-document.service';
import { EmailService } from '../../shared/services/email.service';
import { PhoneService } from '../../shared/services/phone.service';
import { DataSource, QueryFailedError } from 'typeorm';
import { StatsService } from '../../shared/services/stats.service';
import { PlayerClub } from '../../shared/entities/player-club.entity';
import { PlayerTennisCategory } from '../../tennis-categories/entities/player-tennis-category.entity';
import { Account } from '../../payments/entities/account.entity';
import { Status } from '../../shared/entities/status.entity';
import { PlayerStatus } from '../../shared/entities/player-status.entity';

@Injectable()
export class PlayersService {

  private readonly dataSource: DataSource;
  private readonly playerRepository: PlayerRepository;
  private readonly identityDocumentService: IdentityDocumentService;
  private readonly emailService: EmailService;
  private readonly phoneService: PhoneService;
  private readonly statsService: StatsService;

  constructor(playerRepository: PlayerRepository, identityDocumentService: IdentityDocumentService, emailService: EmailService, phoneService: PhoneService, statsService: StatsService, dataSource: DataSource) {
    this.playerRepository = playerRepository;
    this.identityDocumentService = identityDocumentService;
    this.emailService = emailService;
    this.phoneService = phoneService;
    this.statsService = statsService;
    this.dataSource = dataSource;
  }

async create(createPlayerDto: CreatePlayerDto): Promise<Player> {
    if (!createPlayerDto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const newPlayer = new Player({
        firstName: createPlayerDto.firstName,
        secondName: createPlayerDto.secondName ?? null,
        firstLastname: createPlayerDto.firstLastname,
        secondLastname: createPlayerDto.secondLastname ?? null,
        birthday: createPlayerDto.birthday ?? null,
        sex: createPlayerDto.sex,
        place_placeKey: createPlayerDto.place_placeKey,
        photoOne: createPlayerDto.photoOne ?? null,
        photoTwo: createPlayerDto.photoTwo ?? null,
        participations: [],
      });

      const savedPlayer = await queryRunner.manager.save(Player, newPlayer);

      if (createPlayerDto.identityDocuments) {
        await this.identityDocumentService.createWithRunner(queryRunner, {
          type: createPlayerDto.identityDocuments.type,
          docNumber: createPlayerDto.identityDocuments.docNumber,
          Player_profileKey: savedPlayer.profileKey,
        });
      }

      if (createPlayerDto.emails && createPlayerDto.emails.length > 0) {
        for (const email of createPlayerDto.emails) {
          await this.emailService.createWithRunner(queryRunner, {
            address: email.address,
            Player_profileKey: savedPlayer.profileKey,
          });
        }
      }

      if (createPlayerDto.phones && createPlayerDto.phones.length > 0) {
        for (const phone of createPlayerDto.phones) {
          await this.phoneService.createWithRunner(queryRunner, {
            areaCode: phone.areaCode,
            operatorCode: phone.operatorCode,
            phoneNumber: phone.phoneNumber,
            Player_profileKey: savedPlayer.profileKey,
          });
        }
      }

      if (createPlayerDto.tennisCategoriesKeys && createPlayerDto.tennisCategoriesKeys.length > 0) {
        const uniqueCategoryKeys = Array.from(new Set(createPlayerDto.tennisCategoriesKeys));
        const now = new Date();
        for (const tennisCategoryKey of uniqueCategoryKeys) {
          const playerTennisCategory = new PlayerTennisCategory({
            player_profileKey: savedPlayer.profileKey,
            tennisCategory_catKey: tennisCategoryKey,
            rankingPosition: 0,
            lastUpdate: now,
          });
          await queryRunner.manager.save(PlayerTennisCategory, playerTennisCategory);
        }
      }

      if (createPlayerDto.clubsKeys && createPlayerDto.clubsKeys.length > 0) {
        const uniqueClubKeys = Array.from(new Set(createPlayerDto.clubsKeys));
        for (const clubKey of uniqueClubKeys) {
          const playerClub = new PlayerClub({
            Player_profileKey: savedPlayer.profileKey,
            Club_clubKey: clubKey,
          });
          await queryRunner.manager.save(PlayerClub, playerClub);
        }
      }

      await this.statsService.createWithRunner(queryRunner, {
        matchesPlayed: 0,
        matchesWon: 0,
        matchesLost: 0,
        averageMatchesWon: 0,
        setsWon: 0,
        setsLost: 0,
        averageSetsWon: 0,
        gamesWon: 0,
        gamesLost: 0,
        averageGamesWon: 0,
      }, savedPlayer.profileKey);

      const createdAt = new Date();
      const newAccount = new Account({
        accountNumber: 100000 + savedPlayer.profileKey,
        statusAccount: 'ACTIVE',
        balance: 0,
        creditLimit: 0,
        currency: 'USD',
        lastPaymentDate: createdAt,
        lastChargeDate: null,
        createdAt,
        updatedAt: createdAt,
        player_profileKey: savedPlayer.profileKey,
      });
      await queryRunner.manager.save(Account, newAccount);

      const initialStatus =
        (await queryRunner.manager.findOne(Status, {
          where: { statusName: 'Al día' },
        })) ??
        (await queryRunner.manager.findOne(Status, {
          where: { statusKey: 1 },
        }));

      if (!initialStatus) {
        throw new InternalServerErrorException(
          'No se encontró el estado inicial "Al día" en la tabla status.',
        );
      }

      const newPlayerStatus = new PlayerStatus({
        playerStatusDate: createdAt,
        Player_profileKey: savedPlayer.profileKey,
        Status_statusKey: initialStatus.statusKey,
      });
      await queryRunner.manager.save(PlayerStatus, newPlayerStatus);

      await queryRunner.commitTransaction();

      return savedPlayer;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.handleDatabaseError(error, 'Error al crear el jugador');
    } finally {
      await queryRunner.release();
    }
  }

  private handleDatabaseError(error: unknown, fallbackMessage: string): never {
    if (error instanceof HttpException) {
      throw error;
    }

    if (error instanceof QueryFailedError) {
      const driverError = (error as QueryFailedError & {
        driverError?: { code?: string; constraint?: string; detail?: string };
      }).driverError;

      if (driverError?.code === '23505') {
        const constraint = (driverError.constraint ?? '').toLowerCase();
        if (constraint.includes('email_address')) {
          throw new ConflictException('Ya existe un registro con ese correo electrónico.');
        }
        throw new ConflictException(
          `Conflicto de unicidad en base de datos${driverError.detail ? `: ${driverError.detail}` : '.'}`,
        );
      }

      if (driverError?.code === '23503') {
        throw new BadRequestException(
          `Referencia inválida en base de datos (ubicación, club o categoría inexistente)${driverError.detail ? `: ${driverError.detail}` : '.'}`,
        );
      }
    }

    throw new InternalServerErrorException(
      `${fallbackMessage}: ${(error as Error).message}`,
    );
  }

  async findAll() {
    return await this.playerRepository.findAll();
  }

  findAllWithRelations() {
    return this.playerRepository.findAllWithRelations();
  }

  async findById(id: number) {
    return await this.playerRepository.findById(id);
  }

  async update(id: number, updatePlayerDto: UpdatePlayerDto) {

    if (!updatePlayerDto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío');
    }

    let playerToUpdate = await this.playerRepository.findById(id);
    if (!playerToUpdate) {
      throw new NotFoundException(`No se encontró un jugador con el ID ${id}`);
    }

    if (updatePlayerDto.firstName !== undefined) playerToUpdate.firstName = updatePlayerDto.firstName;
    if (updatePlayerDto.secondName !== undefined) playerToUpdate.secondName = updatePlayerDto.secondName ?? null;
    if (updatePlayerDto.firstLastname !== undefined) playerToUpdate.firstLastname = updatePlayerDto.firstLastname;
    if (updatePlayerDto.secondLastname !== undefined) playerToUpdate.secondLastname = updatePlayerDto.secondLastname ?? null;
    if (updatePlayerDto.birthday !== undefined) playerToUpdate.birthday = updatePlayerDto.birthday ?? null;
    if (updatePlayerDto.sex !== undefined) playerToUpdate.sex = updatePlayerDto.sex;
    if (updatePlayerDto.place_placeKey !== undefined) playerToUpdate.place_placeKey = updatePlayerDto.place_placeKey;
    if (updatePlayerDto.photoOne !== undefined) playerToUpdate.photoOne = updatePlayerDto.photoOne ?? null;
    if (updatePlayerDto.photoTwo !== undefined) playerToUpdate.photoTwo = updatePlayerDto.photoTwo ?? null;

    return await this.playerRepository.update(playerToUpdate);
  }

  async deleteById(id: number) {
    return await this.playerRepository.deleteById(id);
  }
}
