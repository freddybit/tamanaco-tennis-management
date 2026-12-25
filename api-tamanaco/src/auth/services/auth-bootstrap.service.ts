import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Email } from '../../shared/entities/email.entity';
import { Profile } from '../../shared/entities/profile.entity';
import { ProfileRole } from '../../shared/entities/profile-role.entity';
import { Role } from '../../shared/entities/role.entity';
import { AuthService } from './auth.service';

@Injectable()
export class AuthBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AuthBootstrapService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly authService: AuthService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.ensureInitialAdmin();
  }

  async ensureInitialAdmin(): Promise<void> {
    const rawEmail = this.configService.get<string>('ADMIN_EMAIL')?.trim();
    const rawPassword = this.configService.get<string>('ADMIN_PASSWORD');

    if (!rawEmail || !rawPassword) {
      this.logger.warn(
        'ADMIN_EMAIL o ADMIN_PASSWORD no configurados; se omite bootstrap de administrador inicial.',
      );
      return;
    }

    const normalizedEmail = rawEmail.toLowerCase();
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const roleRepo = queryRunner.manager.getRepository(Role);
      const emailRepo = queryRunner.manager.getRepository(Email);
      const profileRepo = queryRunner.manager.getRepository(Profile);
      const profileRoleRepo = queryRunner.manager.getRepository(ProfileRole);

      const adminRole = await roleRepo.findOne({ where: { roleName: 'ADMIN' } });
      if (!adminRole) {
        this.logger.warn(
          'Rol ADMIN no encontrado en BD; ejecuta sql/insert-rbac.sql antes de arrancar bootstrap.',
        );
        await queryRunner.rollbackTransaction();
        return;
      }

      let email = await emailRepo
        .createQueryBuilder('email')
        .where('LOWER(TRIM(email.address)) = :address', { address: normalizedEmail })
        .getOne();

      if (!email) {
        email = await emailRepo.save(
          emailRepo.create({
            address: normalizedEmail,
            Player_profileKey: null,
          }),
        );
      }

      let profile = await profileRepo.findOne({
        where: { email_emailKey: email.emailKey },
      });

      let createdProfile = false;
      if (!profile) {
        const hashPassword = await this.authService.hashPassword(rawPassword);
        profile = await profileRepo.save(
          profileRepo.create({
            hashPassword,
            profileCreationDate: new Date(),
            email_emailKey: email.emailKey,
            player_profileKey: null,
          }),
        );
        createdProfile = true;
      }

      const existingProfileRole = await profileRoleRepo.findOne({
        where: {
          profile_profileKey: profile.profileKey,
          role_roleKey: adminRole.roleKey,
        },
      });

      if (!existingProfileRole) {
        await profileRoleRepo.save(
          profileRoleRepo.create({
            profile_profileKey: profile.profileKey,
            role_roleKey: adminRole.roleKey,
          }),
        );
      }

      await queryRunner.commitTransaction();

      if (createdProfile) {
        this.logger.log(`Administrador inicial creado para ${normalizedEmail}`);
      } else {
        this.logger.log(`Administrador inicial verificado para ${normalizedEmail}`);
      }
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(
        'Error ejecutando bootstrap de administrador inicial',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      await queryRunner.release();
    }
  }
}
