import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { TournamentStage } from "./tournament-stage.entity";

@Entity('tournamentstagelink')
@Unique('TournamentStageLink_UQ', ['sourceStageKey', 'targetStageKey'])
@Check('TournamentStageLink_NoSelf_Check', 'sourcestagekey <> targetstagekey')
export class TournamentStageLink {

    @PrimaryGeneratedColumn({ name: 'stagelinkkey', type: 'int' })
    stageLinkKey!: number;

    @Column({ name: 'sourcestagekey', type: 'int' })
    sourceStageKey!: number;

    @Column({ name: 'targetstagekey', type: 'int' })
    targetStageKey!: number;

    @Column({ name: 'linktype', type: 'varchar', length: 30, default: 'QUALIFIERS' })
    linkType!: string;

    @Column({ name: 'linkrule', type: 'jsonb', default: () => "'{}'::jsonb" })
    linkRule!: Record<string, any>;

    @ManyToOne(() => TournamentStage, (stage) => stage.outgoingLinks, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'sourcestagekey' })
    sourceStage?: TournamentStage;

    @ManyToOne(() => TournamentStage, (stage) => stage.incomingLinks, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'targetstagekey' })
    targetStage?: TournamentStage;

    constructor(partial?: Partial<TournamentStageLink>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
