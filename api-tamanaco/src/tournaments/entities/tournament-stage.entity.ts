import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { StageParticipation } from "./stage-participation";
import { Tournament } from "./tournament.entity";
import { Match } from "./match.entity";
import { TournamentStageLink } from "./tournament-stage-link.entity";

@Entity('tournamentstage')
export class TournamentStage {

    @PrimaryGeneratedColumn({ name: 'tournamentstagekey', type: 'int' })
    tournamentStageKey!: number;

    @Column({ name: 'tournamentstagetype', type: 'varchar', length: 50 })
    tournamentStageType!: string;

    @Column({ name: 'stagename', type: 'varchar', length: 100 })
    stageName!: string;

    @Column({ name: 'stageorder', type: 'int', default: 1 })
    stageOrder!: number;

    @Column({ name: 'format', type: 'varchar', length: 30, default: 'CUSTOM' })
    format!: string;

    @Column({ name: 'controlmode', type: 'varchar', length: 20, default: 'AUTO' })
    controlMode!: string;

    @Column({ name: 'status', type: 'varchar', length: 30, default: 'DRAFT' })
    status!: string;

    @Column({ name: 'stageconfig', type: 'jsonb', default: () => "'{}'::jsonb" })
    stageConfig!: Record<string, any>;

    @Column({ name: 'tournament_tourkey', type: 'int' })
    tournament_tourKey!: number;

    @Column({ name: 'tournamentstage_tournamentstagekey', type: 'int', nullable: true })
    tournamentStage_tournamentStageKey!: number | null;

    @OneToMany(() => StageParticipation, (stageParticipation) => stageParticipation.TournamentStage, { cascade: true })
    StageParticipations?: StageParticipation[];

    @OneToMany(() => Match, (match) => match.tournamentStage)
    matches?: Match[];

    @OneToMany(() => TournamentStage, (tournamentStage) => tournamentStage.parentStage, { cascade: true })
    SubStages?: TournamentStage[];

    @OneToMany(() => TournamentStageLink, (link) => link.sourceStage)
    outgoingLinks?: TournamentStageLink[];

    @OneToMany(() => TournamentStageLink, (link) => link.targetStage)
    incomingLinks?: TournamentStageLink[];

    @ManyToOne(() => TournamentStage, (tournamentStage) => tournamentStage.SubStages, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tournamentstage_tournamentstagekey' })
    parentStage?: TournamentStage | null;

    @ManyToOne(() => Tournament, (tournament) => tournament.TournamentStages, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tournament_tourkey' })
    Tournament!: Tournament;

    constructor(partial?: Partial<TournamentStage>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
