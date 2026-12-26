import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Profile } from '../../shared/entities/profile.entity';
import { Role } from '../../shared/entities/role.entity';
import { ProfileRole } from '../../shared/entities/profile-role.entity';
import { IdentityDocument } from '../../shared/entities/identity-document.entity';

@Injectable()
export class AuthRepository {
  constructor(
    @InjectRepository(Profile)
    private readonly profileRepository: Repository<Profile>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(ProfileRole)
    private readonly profileRoleRepository: Repository<ProfileRole>,
    @InjectRepository(IdentityDocument)
    private readonly identityDocumentRepository: Repository<IdentityDocument>,
  ) {}

  private baseProfileQuery() {
    return this.profileRepository
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.email', 'email')
      .leftJoinAndSelect('profile.player', 'player')
      .leftJoinAndSelect('profile.profileRoles', 'profileRole')
      .leftJoinAndSelect('profileRole.role', 'role')
      .leftJoinAndSelect('role.rolePermissions', 'rolePermission')
      .leftJoinAndSelect('rolePermission.permission', 'permission');
  }

  async findProfileById(profileKey: number): Promise<Profile | null> {
    return this.baseProfileQuery()
      .where('profile.profileKey = :profileKey', { profileKey })
      .getOne();
  }

  async findProfileByEmail(normalizedEmail: string): Promise<Profile | null> {
    return this.baseProfileQuery()
      .where('LOWER(TRIM(email.address)) = :address', { address: normalizedEmail })
      .getOne();
  }

  async findProfilesByDocNumber(normalizedDoc: string): Promise<Profile[]> {
    const docs = await this.identityDocumentRepository
      .createQueryBuilder('doc')
      .where('LOWER(TRIM(doc.docNumber)) = LOWER(:docNumber)', { docNumber: normalizedDoc })
      .getMany();

    if (docs.length === 0) {
      return [];
    }

    const playerKeys = [...new Set(docs.map((doc) => doc.Player_profileKey))];
    return this.baseProfileQuery()
      .where('profile.player_profileKey IN (:...playerKeys)', { playerKeys })
      .getMany();
  }

  async findAllProfiles(): Promise<Profile[]> {
    return this.baseProfileQuery()
      .orderBy('profile.profileKey', 'ASC')
      .getMany();
  }

  async findRoleByName(roleName: string): Promise<Role | null> {
    return this.roleRepository.findOne({
      where: { roleName },
    });
  }

  async findRolesByNames(roleNames: string[]): Promise<Role[]> {
    if (roleNames.length === 0) {
      return [];
    }
    return this.roleRepository.find({
      where: { roleName: In(roleNames) },
    });
  }

  async findAllRolesWithPermissions(): Promise<Role[]> {
    return this.roleRepository
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.rolePermissions', 'rolePermission')
      .leftJoinAndSelect('rolePermission.permission', 'permission')
      .orderBy('role.roleKey', 'ASC')
      .addOrderBy('permission.permissionKey', 'ASC')
      .getMany();
  }

  async countProfilesWithRole(roleName: string): Promise<number> {
    return this.profileRoleRepository
      .createQueryBuilder('profileRole')
      .innerJoin('profileRole.role', 'role')
      .where('role.roleName = :roleName', { roleName })
      .getCount();
  }
}
