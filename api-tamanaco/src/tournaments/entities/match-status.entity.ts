import { Column, Entity, OneToMany, PrimaryGeneratedColumn, Unique } from "typeorm";
import { RecordStatusMatch } from "./record-status-match.entity";

@Entity('matchstatus')
@Unique('MatchStatus_StatusName_UQ', ['statusName'])
export class MatchStatus {

    @PrimaryGeneratedColumn({ name: 'matchstatuskey', type: 'int' })
    matchStatusKey!: number;

    @Column({ name: 'statusname', type: 'varchar', length: 50 })
    statusName!: string;

    @Column({ name: 'statusdescription', type: 'text', nullable: true })
    statusDescription!: string | null;

    @OneToMany(() => RecordStatusMatch, (record) => record.matchStatus)
    recordStatusMatches?: RecordStatusMatch[];

    constructor(partial?: Partial<MatchStatus>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
