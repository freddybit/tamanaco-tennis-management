import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Match } from "./match.entity";
import { Double } from "../../players/entities/double.entity";
import { Player } from "../../players/entities/player.entity";

@Entity('playermatch')
@Unique('PlayerMatch_Match_Slot_UQ', ['match_matchKey', 'slotNumber'])
@Check('PlayerMatch_Slot_Check', 'slotnumber IN (1, 2)')
@Check('Arc_Player_Double_Check', '((double_doublekey IS NOT NULL AND player_profilekey IS NULL) OR (player_profilekey IS NOT NULL AND double_doublekey IS NULL))')
export class PlayerMatch {

    @PrimaryGeneratedColumn({ name: 'playermatchkey', type: 'int' })
    playerMatchKey!: number;

    @Column({ name: 'matchdate', type: 'timestamp' })
    matchDate!: Date;

    @Column({ name: 'slotnumber', type: 'smallint', default: 1 })
    slotNumber!: number;

    @Column({ name: 'match_matchkey', type: 'int' })
    match_matchKey!: number;

    @Column({ name: 'double_doublekey', type: 'int', nullable: true })
    double_doubleKey!: number | null;

    @Column({ name: 'player_profilekey', type: 'int', nullable: true })
    player_profileKey!: number | null;

    @ManyToOne(() => Match, (match) => match.playerMatches, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'match_matchkey' })
    match!: Match;

    @ManyToOne(() => Double, (double) => double.playerMatches, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'double_doublekey' })
    double?: Double | null;

    @ManyToOne(() => Player, (player) => player.playerMatches, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player?: Player | null;

    constructor(partial?: Partial<PlayerMatch>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
