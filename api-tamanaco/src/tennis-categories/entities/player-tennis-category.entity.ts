import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { TennisCategory } from "./tennis-category.entity";
import { Player } from "../../players/entities/player.entity";

@Entity('playertenniscategory')
@Unique('PlayerTennisCategory_UQ', ['player_profileKey', 'tennisCategory_catKey'])
export class PlayerTennisCategory {

    @PrimaryGeneratedColumn({ name: 'platencatkey', type: 'int' })
    plaTenCatKey!: number;

    @Column({ name: 'rankingposition', type: 'int' })
    rankingPosition!: number;

    @Column({ name: 'lastupdate', type: 'timestamp' })
    lastUpdate!: Date;

    @Column({ name: 'player_profilekey', type: 'int' })
    player_profileKey!: number;

    @Column({ name: 'tenniscategory_catkey', type: 'int' })
    tennisCategory_catKey!: number;

    @ManyToOne(() => TennisCategory, (tennisCategory) => tennisCategory.playerTennisCategories, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tenniscategory_catkey' })
    tennisCategory!: TennisCategory;

    @ManyToOne(() => Player, (player) => player.playerTennisCategories, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player!: Player;

    constructor(partial?: Partial<PlayerTennisCategory>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
