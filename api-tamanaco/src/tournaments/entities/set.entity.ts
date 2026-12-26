import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Match } from "./match.entity";

@Entity('set')
export class Set {

    @PrimaryGeneratedColumn({ name: 'setkey', type: 'int' })
    setKey!: number;

    @Column({ name: 'setnumber', type: 'int' })
    setNumber!: number;

    @Column({ name: 'gamesplayerone', type: 'int' })
    gamesPlayerOne!: number;

    @Column({ name: 'gamesplayertwo', type: 'int' })
    gamesPlayerTwo!: number;

    @Column({ name: 'tiebreak', type: 'boolean', nullable: true })
    tieBreak!: boolean | null;

    @Column({ name: 'tieplayerone', type: 'int', nullable: true })
    tiePlayerOne!: number | null;

    @Column({ name: 'tieplayertwo', type: 'int', nullable: true })
    tiePlayerTwo!: number | null;

    @Column({ name: 'match_matchkey', type: 'int' })
    match_matchKey!: number;

    @Column({ name: 'supertiebreak', type: 'boolean', nullable: true })
    superTieBreak!: boolean | null;

    @ManyToOne(() => Match, (match) => match.sets, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'match_matchkey' })
    match!: Match;

    constructor(partial?: Partial<Set>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
