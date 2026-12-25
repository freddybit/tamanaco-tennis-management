import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Profile } from "./profile.entity";
import { Role } from "./role.entity";

@Entity('profilerole')
@Unique('ProfileRole_UQ', ['profile_profileKey', 'role_roleKey'])
export class ProfileRole {

    @PrimaryGeneratedColumn({ name: 'profilerolekey', type: 'int' })
    profileRoleKey!: number;

    @Column({ name: 'profile_profilekey', type: 'int' })
    profile_profileKey!: number;

    @Column({ name: 'role_rolekey', type: 'int' })
    role_roleKey!: number;

    @ManyToOne(() => Profile, (profile) => profile.profileRoles, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'profile_profilekey' })
    profile!: Profile;

    @ManyToOne(() => Role, (role) => role.profileRoles, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'role_rolekey' })
    role!: Role;

    constructor(partial?: Partial<ProfileRole>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
