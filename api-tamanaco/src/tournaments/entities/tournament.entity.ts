import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Participation } from "./participation.entity";
import { TennisCategory } from "../../tennis-categories/entities/tennis-category.entity";
import { TournamentStage } from "./tournament-stage.entity";

@Entity('tournament')
export class Tournament {

    @PrimaryGeneratedColumn({ name: 'tourkey', type: 'int' })
    tourKey!: number;

    @Column({ name: 'tourname', type: 'varchar', length: 100 })
    tourName!: string;

    @Column({ name: 'tourdescription', type: 'text', nullable: true })
    tourDescription!: string | null;

    @Column({ name: 'startdate', type: 'timestamp', nullable: true })
    startDate!: Date | null;

    @Column({ name: 'enddate', type: 'timestamp', nullable: true })
    endDate!: Date | null;

    @Column({ name: 'status', type: 'varchar', length: 30, default: 'DRAFT' })
    status!: string;

    @Column({ name: 'modality', type: 'varchar', length: 20, default: 'SINGLES' })
    modality!: string;

    @Column({ name: 'defaultfee', type: 'numeric', precision: 10, scale: 2, default: 0 })
    defaultFee!: number;

    @Column({ name: 'tenniscategory_catkey', type: 'int' })
    tennisCategory_catKey!: number;

    @OneToMany(() => Participation, (participation) => participation.tournament, { cascade: true })
    participations!: Participation[];

    @OneToMany(() => TournamentStage, (tournamentStage) => tournamentStage.Tournament, { cascade: true })
    TournamentStages!: TournamentStage[];

    @ManyToOne(() => TennisCategory, (tennisCategory) => tennisCategory.tournaments)
    @JoinColumn({ name: 'tenniscategory_catkey' })
    tennisCategory!: TennisCategory;

    constructor(partial?: Partial<Tournament>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
