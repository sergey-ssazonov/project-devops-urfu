import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppController } from '../src/app/app.controller';
import { AppService } from '../src/app/app.service';
import { TaleImagesController } from '../src/app/tale-images/tale-images.controller';
import { TaleImagesService } from '../src/app/tale-images/tale-images.service';

describe('HTTP lifecycle and database image upload', () => {
  let app: INestApplication;
  const database = { query: jest.fn() };
  const images = {
    create: jest.fn(async (file) => ({
      id: 'image',
      filename: 'image.png',
      originalName: 'image.png',
      data: file.buffer,
    })),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AppController, TaleImagesController],
      providers: [
        AppService,
        { provide: DataSource, useValue: database },
        { provide: TaleImagesService, useValue: images },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it('keeps liveness separate from database readiness', async () => {
    await request(app.getHttpServer()).get('/api/health/live').expect(200);
    database.query.mockRejectedValueOnce(new Error('offline'));
    await request(app.getHttpServer()).get('/api/health/ready').expect(503);
  });
  it('rejects writes without an API key', async () => {
    await request(app.getHttpServer())
      .post('/api/tale-images')
      .attach('file', Buffer.from('image'), {
        filename: 'test.png',
        contentType: 'image/png',
      })
      .expect(403);
  });
  it('uploads in memory and never exposes binary contents in metadata', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/tale-images')
      .set('x-api-key', 'test-key')
      .attach('file', Buffer.from([0, 255]), {
        filename: 'test.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect(images.create).toHaveBeenCalledWith(
      expect.objectContaining({ buffer: Buffer.from([0, 255]) }),
    );
    expect(response.body).not.toHaveProperty('data');
    expect(response.body).not.toHaveProperty('path');
  });
});
