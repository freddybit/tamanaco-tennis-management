import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Permission } from "./permission.entity";
import { Role } from "./role.entity";

@Entity('rolepermission')
@Unique('RolePermission_UQ', ['permission_permissionKey', 'role_roleKey'])
export class RolePermission {

    @PrimaryGeneratedColumn({ name: 'rolepermissionkey', type: 'int' })
    rolePermissionKey!: number;

    @Column({ name: 'permission_permissionkey', type: 'int' })
    permission_permissionKey!: number;

    @Column({ name: 'role_rolekey', type: 'int' })
    role_roleKey!: number;

    @ManyToOne(() => Permission, (permission) => permission.rolePermissions, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'permission_permissionkey' })
    permission!: Permission;

    @ManyToOne(() => Role, (role) => role.rolePermissions, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'role_rolekey' })
    role!: Role;

    constructor(partial?: Partial<RolePermission>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
