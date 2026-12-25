import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { StageParticipation } from "./stage-participation";
import { Tournament } from "./tournament.entity";
import { Match } from "./match.entity";

@Entity('tournamentstage')
export class TournamentStage {

    @PrimaryGeneratedColumn({ name: 'tournamentstagekey', type: 'int' })
    tournamentStageKey!: number;

    @Column({ name: 'tournamentstagetype', type: 'varchar', length: 50 })
    tournamentStageType!: string;

    @Column({ name: 'stagename', type: 'varchar', length: 100 })
    stageName!: string;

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
