import { Check, Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryGeneratedColumn } from "typeorm";
import { Tournament } from "./tournament.entity";
import { Player } from "../../players/entities/player.entity";
import { Double } from "../../players/entities/double.entity";
import { Stats } from "../../shared/entities/stats.entity";
import { Charge } from "../../payments/entities/charge.entity";
import { StageParticipation } from "./stage-participation";

@Entity('participation')
@Check('Arc_Participation_Player_Double_Check', '((double_doublekey IS NOT NULL AND player_profilekey IS NULL) OR (player_profilekey IS NOT NULL AND double_doublekey IS NULL))')
export class Participation {

    @PrimaryGeneratedColumn({ name: 'parkey', type: 'int' })
    partKey!: number;

    @Column({ name: 'startdate', type: 'timestamp', nullable: true })
    startDate!: Date | null;

    @Column({ name: 'enddate', type: 'timestamp', nullable: true })
    endDate!: Date | null;

    @Column({ name: 'tournamentamount', type: 'numeric', precision: 10, scale: 2 })
    tournamentAmount!: number;

    @Column({ name: 'tournament_tourkey', type: 'int' })
    tournament_tourKey!: number;

    @Column({ name: 'player_profilekey', type: 'int', nullable: true })
    player_profileKey!: number | null;

    @Column({ name: 'double_doublekey', type: 'int', nullable: true })
    double_doubleKey!: number | null;

    @OneToOne(() => Stats, (stats) => stats.participation, { cascade: true })
    stats?: Stats | null;

    @OneToOne(() => Charge, (charge) => charge.participation, { cascade: true })
    charge?: Charge | null;

    @OneToMany(() => StageParticipation, (stageParticipation) => stageParticipation.Participation, { cascade: true })
    StageParticipations?: StageParticipation[];

    @ManyToOne(() => Tournament, (tour) => tour.participations, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tournament_tourkey' })
    tournament!: Tournament;

    @ManyToOne(() => Player, (player) => player.participations, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player?: Player | null;

    @ManyToOne(() => Double, (double) => double.participations, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'double_doublekey' })
    double?: Double | null;

    constructor(partial?: Partial<Participation>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
