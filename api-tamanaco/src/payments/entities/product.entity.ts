import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Charge } from "./charge.entity";

@Entity('product')
export class Product {

    @PrimaryGeneratedColumn({ name: 'productkey', type: 'int' })
    productKey!: number;

    @Column({ name: 'productdescription', type: 'text' })
    productDescription!: string;

    @Column({ name: 'productobservation', type: 'text', nullable: true })
    productObservation!: string | null;

    @Column({ name: 'productdate', type: 'timestamp' })
    productDate!: Date;

    @Column({ name: 'productprice', type: 'numeric', precision: 10, scale: 2 })
    productPrice!: number;

    @OneToMany(() => Charge, (charge) => charge.product)
    charges?: Charge[];

    constructor(partial?: Partial<Product>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
