import { ConflictException, INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PlayersController } from './players.controller';
import { PlayersService } from '../services/players.service';

describe('PlayersController HTTP + ValidationPipe (SPEC-003, SPEC-004, SPEC-005)', () => {
  let app: INestApplication;
  let playersService: {
    create: jest.Mock;
    findAll: jest.Mock;
    findAllWithRelations: jest.Mock;
    findById: jest.Mock;
    update: jest.Mock;
    deleteById: jest.Mock;
  };

  beforeAll(async () => {
    playersService = {
      create: jest.fn(),
      findAll: jest.fn().mockResolvedValue([]),
      findAllWithRelations: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      update: jest.fn(),
      deleteById: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [PlayersController],
      providers: [{ provide: PlayersService, useValue: playersService }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('SPEC-003: rejects POST /players with 400 when required fields are missing or email/birthday invalid', async () => {
    await request(app.getHttpServer())
      .post('/players')
      .send({
        firstName: '',
        firstLastname: 'Perez',
        sex: 'M',
        place_placeKey: 2,
        birthday: 'not-a-date',
        emails: [{ address: 'not-an-email' }],
      })
      .expect(400);

    expect(playersService.create).not.toHaveBeenCalled();
  });

  it('SPEC-003: rejects unknown fields with 400 (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/players')
      .send({
        firstName: 'Ana',
        firstLastname: 'Perez',
        sex: 'F',
        place_placeKey: 2,
        unexpectedField: 'hacker',
      })
      .expect(400);

    expect(playersService.create).not.toHaveBeenCalled();
  });

  it('SPEC-003: returns 409 Conflict when service detects duplicate email', async () => {
    playersService.create.mockRejectedValueOnce(
      new ConflictException('Ya existe un registro con ese correo electrónico.'),
    );

    await request(app.getHttpServer())
      .post('/players')
      .send({
        firstName: 'Ana',
        firstLastname: 'Perez',
        sex: 'F',
        place_placeKey: 2,
        emails: [{ address: 'ana@club.com' }],
      })
      .expect(409);
  });

  it('SPEC-004: accepts valid partial PATCH /players/:id and returns 200', async () => {
    playersService.update.mockResolvedValueOnce({ profileKey: 1, sex: 'F' });

    const res = await request(app.getHttpServer())
      .patch('/players/1')
      .send({ sex: 'F' })
      .expect(200);

    expect(res.body).toEqual({ profileKey: 1, sex: 'F' });
  });

  it('SPEC-005: returns 404 on DELETE /players/:id when player does not exist', async () => {
    playersService.deleteById.mockRejectedValueOnce(new NotFoundException('Not found'));

    await request(app.getHttpServer()).delete('/players/999999').expect(404);
  });
});
