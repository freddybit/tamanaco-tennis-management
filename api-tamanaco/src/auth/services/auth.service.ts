import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { StringValue } from 'ms';
import { Profile } from '../../shared/entities/profile.entity';
import { AuthRepository } from '../repositories/auth.repository';
import { LoginDto } from '../dto/login.dto';
import type {
  AuthUserDto,
  JwtPayload,
  LoginResponseDto,
} from '../interfaces/auth.interfaces';

const INVALID_CREDENTIALS_MSG = 'Credenciales inválidas';
const DEFAULT_JWT_EXPIRES_IN = '8h';
const BCRYPT_SALT_ROUNDS = 10;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async hashPassword(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
  }

  async verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, hash);
  }

  toAuthUser(profile: Profile): AuthUserDto {
    const rolesSet = new Set<string>();
    const permissionsSet = new Set<string>();

    for (const profileRole of profile.profileRoles ?? []) {
      const role = profileRole.role;
      if (!role) continue;
      rolesSet.add(role.roleName);
      for (const rolePermission of role.rolePermissions ?? []) {
        if (rolePermission.permission?.slug) {
          permissionsSet.add(rolePermission.permission.slug);
        }
      }
    }

    const emailAddress = profile.email?.address ?? '';
    const player = profile.player
      ? {
          profileKey: profile.player.profileKey,
          firstName: profile.player.firstName,
          firstLastname: profile.player.firstLastname,
        }
      : null;

    const displayName = player
      ? `${player.firstName} ${player.firstLastname}`.trim()
      : emailAddress.split('@')[0] || 'Usuario';

    return {
      profileKey: profile.profileKey,
      email: emailAddress,
      playerKey: profile.player_profileKey ?? null,
      displayName,
      roles: [...rolesSet].sort(),
      permissions: [...permissionsSet].sort(),
      player,
    };
  }

  async login(dto: LoginDto): Promise<LoginResponseDto> {
    const rawIdentifier = dto.identifier?.trim() ?? '';
    if (!rawIdentifier || !dto.password) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
    }

    let profile: Profile | null = null;

    if (rawIdentifier.includes('@')) {
      const normalizedEmail = rawIdentifier.toLowerCase();
      profile = await this.authRepository.findProfileByEmail(normalizedEmail);
    } else {
      const profiles = await this.authRepository.findProfilesByDocNumber(rawIdentifier);
      if (profiles.length > 1) {
        this.logger.warn(
          `Ambiguous login attempt by identity document (matched ${profiles.length} profiles)`,
        );
        throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
      }
      profile = profiles[0] ?? null;
    }

    if (!profile) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
    }

    const isPasswordValid = await this.verifyPassword(dto.password, profile.hashPassword);
    if (!isPasswordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
    }

    const user = this.toAuthUser(profile);
    const expiresIn =
      this.configService.get<string>('JWT_EXPIRES_IN')?.trim() || DEFAULT_JWT_EXPIRES_IN;

    const payload: JwtPayload = {
      sub: user.profileKey,
      email: user.email,
      playerKey: user.playerKey,
      roles: user.roles,
      permissions: user.permissions,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: expiresIn as StringValue,
    });

    return {
      accessToken,
      expiresIn,
      user,
    };
  }

  async getActiveUserByProfileKey(profileKey: number): Promise<AuthUserDto | null> {
    const profile = await this.authRepository.findProfileById(profileKey);
    if (!profile) {
      return null;
    }
    return this.toAuthUser(profile);
  }

  async getMe(profileKey: number): Promise<AuthUserDto> {
    const user = await this.getActiveUserByProfileKey(profileKey);
    if (!user) {
      throw new UnauthorizedException('Sesión inválida o perfil no encontrado');
    }
    return user;
  }
}
