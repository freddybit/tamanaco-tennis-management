import { Inject, Injectable } from "@nestjs/common";
import { Status } from "../entities/status.entity";
import { Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";

@Injectable()
export class StatusRepository {
    
    private readonly typeOrmRepository: Repository<Status>;

    constructor(
        @InjectRepository(Status)
        typeOrmRepository: Repository<Status>
    ) { 
        this.typeOrmRepository = typeOrmRepository;
    }

    async create(status: Status) {
        const newStatus = this.typeOrmRepository.create(status);
        return await this.typeOrmRepository.save(newStatus);
    }

    async findById(statusKey: number): Promise<Status | null> {
        return await this.typeOrmRepository.findOne({
            where: { statusKey },
            relations: {
                playerStatus: true
            }
        });
    }

    async findAll(): Promise<Status[]> {
        return await this.typeOrmRepository.find();
    }

    async update(updateStatus: Status) {
        await this.typeOrmRepository.update(    
            { statusKey: updateStatus.statusKey },
            { 
                statusName: updateStatus.statusName,
                statusDescription: updateStatus.statusDescription
            }
        );
    }

    async deleteById(statusKey: number) {
        await this.typeOrmRepository.delete({ statusKey });
    }

}