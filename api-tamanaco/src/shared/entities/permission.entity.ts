import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { RolePermission } from "./role-permission.entity";

@Entity('permission')
export class Permission {

    @PrimaryGeneratedColumn({ name: 'permissionkey', type: 'int' })
    permissionKey!: number;

    @Column({ name: 'module', type: 'text' })
    module!: string;

    @Column({ name: 'slug', type: 'text', unique: true })
    slug!: string;

    @Column({ name: 'description', type: 'text', nullable: true })
    description!: string | null;

    @OneToMany(() => RolePermission, (rolePermission) => rolePermission.permission)
    rolePermissions?: RolePermission[];

    constructor(partial?: Partial<Permission>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
