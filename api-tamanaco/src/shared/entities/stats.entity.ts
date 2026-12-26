import { Check, Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from "typeorm";
import { Player } from "../../players/entities/player.entity";
import { Participation } from "../../tournaments/entities/participation.entity";

@Entity('stats')
@Check('Arc_Stats_Player_Participation_Check', '((player_profilekey IS NOT NULL AND participation_parkey IS NULL) OR (participation_parkey IS NOT NULL AND player_profilekey IS NULL))')
export class Stats {

    @PrimaryGeneratedColumn({ name: 'statskey', type: 'int' })
    statsKey!: number;

    @Column({ name: 'matchesplayed', type: 'int', default: 0 })
    matchesPlayed!: number;

    @Column({ name: 'matcheswon', type: 'int', default: 0 })
    matchesWon!: number;

    @Column({ name: 'matcheslost', type: 'int', default: 0 })
    matchesLost!: number;

    @Column({ name: 'averagematcheswon', type: 'numeric', precision: 5, scale: 2, default: 0 })
    averageMatchesWon!: number;

    @Column({ name: 'setswon', type: 'int', default: 0 })
    setsWon!: number;

    @Column({ name: 'setslost', type: 'int', default: 0 })
    setsLost!: number;

    @Column({ name: 'averagesetswon', type: 'numeric', precision: 5, scale: 2, default: 0 })
    averageSetsWon!: number;

    @Column({ name: 'gameswon', type: 'int', default: 0 })
    gamesWon!: number;

    @Column({ name: 'gameslost', type: 'int', default: 0 })
    gamesLost!: number;

    @Column({ name: 'averagegameswon', type: 'numeric', precision: 5, scale: 2, default: 0 })
    averageGamesWon!: number;

    @Column({ name: 'player_profilekey', type: 'int', nullable: true, unique: true })
    player_profileKey!: number | null;

    @Column({ name: 'participation_parkey', type: 'int', nullable: true, unique: true })
    participation_parKey!: number | null;

    @OneToOne(() => Player, (player) => player.stats, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player?: Player | null;

    @OneToOne(() => Participation, (participation) => participation.stats, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'participation_parkey' })
    participation?: Participation | null;

    constructor(partial?: Partial<Stats>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
