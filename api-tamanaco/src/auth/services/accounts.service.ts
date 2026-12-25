import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { Player } from '../../players/entities/player.entity';
import { Email } from '../../shared/entities/email.entity';
import { Profile } from '../../shared/entities/profile.entity';
import { ProfileRole } from '../../shared/entities/profile-role.entity';
import { Role } from '../../shared/entities/role.entity';
import { AuthRepository } from '../repositories/auth.repository';
import { AuthService } from './auth.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileRolesDto } from '../dto/update-profile-roles.dto';
import type {
  AccountProfileDto,
  RoleWithPermissionsDto,
} from '../interfaces/auth.interfaces';

@Injectable()
export class AccountsService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly authService: AuthService,
    private readonly dataSource: DataSource,
  ) {}

  private toAccountProfile(profile: Profile): AccountProfileDto {
    const authUser = this.authService.toAuthUser(profile);
    return {
      profileKey: authUser.profileKey,
      email: authUser.email,
      playerKey: authUser.playerKey,
      displayName: authUser.displayName,
      profileCreationDate: profile.profileCreationDate,
      roles: authUser.roles,
      permissions: authUser.permissions,
      player: authUser.player,
    };
  }

  private normalizeRoleNames(rawRoles: string[]): string[] {
    return [
      ...new Set(
        rawRoles
          .map((role) => role.trim().toUpperCase())
          .filter((role) => role.length > 0),
      ),
    ];
  }

  private handlePersistenceError(error: unknown): never {
    if (error instanceof HttpException) {
      throw error;
    }

    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string; detail?: string } | undefined;
      if (driverError?.code === '23505') {
        throw new ConflictException(
          'Ya existe una cuenta con ese correo electrónico o jugador vinculado.',
        );
      }
      if (
        driverError?.code === '23503' ||
        driverError?.code === '23502' ||
        driverError?.code === '22P02'
      ) {
        throw new BadRequestException(
          'Los datos enviados violan restricciones de integridad de la base de datos.',
        );
      }
    }

    throw new InternalServerErrorException('Error interno al procesar la cuenta.');
  }

  async listProfiles(): Promise<AccountProfileDto[]> {
    const profiles = await this.authRepository.findAllProfiles();
    return profiles.map((profile) => this.toAccountProfile(profile));
  }

  async listRoles(): Promise<RoleWithPermissionsDto[]> {
    const roles = await this.authRepository.findAllRolesWithPermissions();
    return roles.map((role) => ({
      roleKey: role.roleKey,
      roleName: role.roleName,
      roleDescription: role.roleDescription ?? null,
      permissions: (role.rolePermissions ?? [])
        .filter((rp) => Boolean(rp.permission))
        .map((rp) => ({
          permissionKey: rp.permission.permissionKey,
          module: rp.permission.module,
          slug: rp.permission.slug,
          description: rp.permission.description ?? null,
        })),
    }));
  }

  async createProfile(dto: CreateProfileDto): Promise<AccountProfileDto> {
    const isPlayerAccount = dto.playerKey !== undefined && dto.playerKey !== null;
    const requestedRoleNames = dto.roleNames
      ? this.normalizeRoleNames(dto.roleNames)
      : isPlayerAccount
        ? ['PLAYER']
        : [];

    if (requestedRoleNames.length === 0) {
      throw new BadRequestException('Debe especificar al menos un rol válido.');
    }

    if (!isPlayerAccount && !dto.email?.trim()) {
      throw new BadRequestException(
        'El correo electrónico es obligatorio para cuentas sin jugador vinculado.',
      );
    }

    const roles = await this.authRepository.findRolesByNames(requestedRoleNames);
    if (roles.length !== requestedRoleNames.length) {
      const found = new Set(roles.map((r) => r.roleName));
      const missing = requestedRoleNames.filter((name) => !found.has(name));
      throw new BadRequestException(`Roles no válidos: ${missing.join(', ')}`);
    }

    const hashPassword = await this.authService.hashPassword(dto.password);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const emailRepo = queryRunner.manager.getRepository(Email);
      const playerRepo = queryRunner.manager.getRepository(Player);
      const profileRepo = queryRunner.manager.getRepository(Profile);
      const profileRoleRepo = queryRunner.manager.getRepository(ProfileRole);

      let targetEmail: Email;
      let targetPlayerKey: number | null = null;

      if (!isPlayerAccount) {
        const normalizedEmail = dto.email!.trim().toLowerCase();
        const existingEmail = await emailRepo
          .createQueryBuilder('email')
          .where('LOWER(TRIM(email.address)) = :address', { address: normalizedEmail })
          .getOne();

        if (existingEmail) {
          throw new ConflictException(
            'El correo electrónico ya está registrado en el sistema.',
          );
        }

        targetEmail = await emailRepo.save(
          emailRepo.create({
            address: normalizedEmail,
            Player_profileKey: null,
          }),
        );
      } else {
        targetPlayerKey = dto.playerKey!;
        const player = await playerRepo.findOne({
          where: { profileKey: targetPlayerKey },
          relations: { emails: true, profile: true },
        });

        if (!player) {
          throw new NotFoundException(`Jugador con id ${targetPlayerKey} no encontrado.`);
        }

        if (player.profile) {
          throw new ConflictException('El jugador ya posee una cuenta activa.');
        }

        if (dto.email?.trim()) {
          const normalizedEmail = dto.email.trim().toLowerCase();
          const existingEmail = await emailRepo
            .createQueryBuilder('email')
            .leftJoinAndSelect('email.profiles', 'profiles')
            .where('LOWER(TRIM(email.address)) = :address', { address: normalizedEmail })
            .getOne();

          if (existingEmail) {
            if (
              existingEmail.Player_profileKey !== targetPlayerKey ||
              (existingEmail.profiles && existingEmail.profiles.length > 0)
            ) {
              throw new ConflictException(
                'El correo electrónico ya pertenece a otro jugador o cuenta.',
              );
            }
            targetEmail = existingEmail;
          } else {
            targetEmail = await emailRepo.save(
              emailRepo.create({
                address: normalizedEmail,
                Player_profileKey: targetPlayerKey,
              }),
            );
          }
        } else {
          const playerEmails = player.emails ?? [];
          if (playerEmails.length !== 1) {
            throw new BadRequestException(
              'Debe especificar el correo electrónico para activar la cuenta de este jugador.',
            );
          }

          const existingProfileForEmail = await profileRepo.findOne({
            where: { email_emailKey: playerEmails[0].emailKey },
          });
          if (existingProfileForEmail) {
            throw new ConflictException(
              'El correo electrónico del jugador ya está vinculado a otra cuenta.',
            );
          }
          targetEmail = playerEmails[0];
        }
      }

      const savedProfile = await profileRepo.save(
        profileRepo.create({
          hashPassword,
          profileCreationDate: new Date(),
          email_emailKey: targetEmail.emailKey,
          player_profileKey: targetPlayerKey,
        }),
      );

      for (const role of roles) {
        await profileRoleRepo.save(
          profileRoleRepo.create({
            profile_profileKey: savedProfile.profileKey,
            role_roleKey: role.roleKey,
          }),
        );
      }

      await queryRunner.commitTransaction();

      const fullProfile = await this.authRepository.findProfileById(savedProfile.profileKey);
      if (!fullProfile) {
        throw new InternalServerErrorException('No se pudo recuperar el perfil creado.');
      }

      return this.toAccountProfile(fullProfile);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.handlePersistenceError(error);
    } finally {
      await queryRunner.release();
    }
  }

  async updateProfileRoles(
    profileKey: number,
    dto: UpdateProfileRolesDto,
  ): Promise<AccountProfileDto> {
    const existingProfile = await this.authRepository.findProfileById(profileKey);
    if (!existingProfile) {
      throw new NotFoundException(`Perfil con id ${profileKey} no encontrado.`);
    }

    const requestedRoleNames = this.normalizeRoleNames(dto.roleNames);
    if (requestedRoleNames.length === 0) {
      throw new BadRequestException('La lista de roles no puede estar vacía.');
    }

    const targetRoles: Role[] = await this.authRepository.findRolesByNames(requestedRoleNames);
    if (targetRoles.length !== requestedRoleNames.length) {
      const found = new Set(targetRoles.map((r) => r.roleName));
      const missing = requestedRoleNames.filter((name) => !found.has(name));
      throw new BadRequestException(`Roles no válidos: ${missing.join(', ')}`);
    }

    const currentRoleNames = new Set(
      (existingProfile.profileRoles ?? [])
        .map((pr) => pr.role?.roleName)
        .filter((name): name is string => Boolean(name)),
    );

    const removingAdmin =
      currentRoleNames.has('ADMIN') && !requestedRoleNames.includes('ADMIN');

    if (removingAdmin) {
      const adminCount = await this.authRepository.countProfilesWithRole('ADMIN');
      if (adminCount <= 1) {
        throw new BadRequestException(
          'No se puede remover el rol ADMIN del último administrador del sistema.',
        );
      }
    }

    const hashPassword = await this.authService.hashPassword(dto.password);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const profileRoleRepo = queryRunner.manager.getRepository(ProfileRole);
      await profileRoleRepo.delete({ profile_profileKey: profileKey });

      for (const role of targetRoles) {
        await profileRoleRepo.save(
          profileRoleRepo.create({
            profile_profileKey: profileKey,
            role_roleKey: role.roleKey,
          }),
        );
      }

      await queryRunner.commitTransaction();

      const updatedProfile = await this.authRepository.findProfileById(profileKey);
      if (!updatedProfile) {
        throw new InternalServerErrorException('No se pudo recuperar el perfil actualizado.');
      }
      return this.toAccountProfile(updatedProfile);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.handlePersistenceError(error);
    } finally {
      await queryRunner.release();
    }
  }
}
