import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { RolePermission } from "./role-permission.entity";
import { ProfileRole } from "./profile-role.entity";

@Entity('role')
export class Role {

    @PrimaryGeneratedColumn({ name: 'rolekey', type: 'int' })
    roleKey!: number;

    @Column({ name: 'rolename', type: 'varchar', length: 100, unique: true })
    roleName!: string;

    @Column({ name: 'roledescription', type: 'text', nullable: true })
    roleDescription!: string | null;

    @OneToMany(() => RolePermission, (rolePermission) => rolePermission.role)
    rolePermissions?: RolePermission[];

    @OneToMany(() => ProfileRole, (profileRole) => profileRole.role)
    profileRoles?: ProfileRole[];

    constructor(partial?: Partial<Role>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
