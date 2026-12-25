import {
  ConflictException,
  ForbiddenException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PlayersController } from './players.controller';
import { PlayersService } from '../services/players.service';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

describe('PlayersController HTTP + ValidationPipe + Ownership (SPEC-003..005, SPEC-014)', () => {
  let app: INestApplication;
  let controller: PlayersController;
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

    controller = moduleRef.get(PlayersController);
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

  it('SPEC-014: allows PLAYER with players:read_self to read own record and blocks others with 403', async () => {
    playersService.findById.mockResolvedValue({ profileKey: 5, firstName: 'Maria' });

    const playerUser: AuthUserDto = {
      profileKey: 2,
      email: 'maria@club.com',
      playerKey: 5,
      displayName: 'Maria',
      roles: ['PLAYER'],
      permissions: ['players:read_self'],
      player: { profileKey: 5, firstName: 'Maria', firstLastname: 'Lopez' },
    };

    await expect(controller.findOne(5, playerUser)).resolves.toEqual({
      profileKey: 5,
      firstName: 'Maria',
    });

    expect(() => controller.findOne(6, playerUser)).toThrow(ForbiddenException);
  });
});
