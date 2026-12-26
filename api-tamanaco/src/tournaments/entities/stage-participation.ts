import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { TournamentStage } from "./tournament-stage.entity";
import { Participation } from "./participation.entity";

@Entity('stageparticipation')
@Unique('StageParticipation_UQ', ['TournamentStage_tournamentStageKey', 'Participation_parKey'])
export class StageParticipation {

    @PrimaryGeneratedColumn({ name: 'stageparticipationkey', type: 'int' })
    stageParticipationKey!: number;

    @Column({ name: 'seednumber', type: 'int', nullable: true })
    seedNumber!: number | null;

    @Column({ name: 'entrytype', type: 'varchar', length: 30, default: 'MANUAL' })
    entryType!: string;

    @Column({ name: 'manualslot', type: 'int', nullable: true })
    manualSlot!: number | null;

    @Column({ name: 'manualtiebreakrank', type: 'int', nullable: true })
    manualTiebreakRank!: number | null;

    @Column({ name: 'tournamentstage_tournamentstagekey', type: 'int' })
    TournamentStage_tournamentStageKey!: number;

    @Column({ name: 'participation_parkey', type: 'int' })
    Participation_parKey!: number;

    @ManyToOne(() => TournamentStage, (tournamentStage) => tournamentStage.StageParticipations, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tournamentstage_tournamentstagekey' })
    TournamentStage!: TournamentStage;

    @ManyToOne(() => Participation, (participation) => participation.StageParticipations, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'participation_parkey' })
    Participation!: Participation;

    constructor(partial?: Partial<StageParticipation>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
