import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Club } from "./club.entity";
import { Player } from "../../players/entities/player.entity";

@Entity('playerclub')
@Unique('PlayerClub_UQ', ['Player_profileKey', 'Club_clubKey'])
export class PlayerClub {

    @PrimaryGeneratedColumn({ name: 'playerclubkey', type: 'int' })
    playerClubKey!: number;

    @Column({ name: 'player_profilekey', type: 'int' })
    Player_profileKey!: number;

    @Column({ name: 'club_clubkey', type: 'int' })
    Club_clubKey!: number;

    @ManyToOne(() => Player, (player) => player.playerClubs, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player!: Player;

    @ManyToOne(() => Club, (club) => club.playerClubs, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'club_clubkey' })
    club!: Club;

    constructor(partial?: Partial<PlayerClub>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
