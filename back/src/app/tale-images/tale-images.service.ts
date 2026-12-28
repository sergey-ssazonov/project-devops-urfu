import { randomUUID } from 'crypto';
import { extname } from 'path';
import { fixOriginalName } from '../../core/utils/fix-originalname';
import { resolveMimeType } from '../../core/utils/resolve-mimetype';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TaleImage } from './entities/tale-image.entity';
import { TaleImageNotFoundException } from '../../core/exceptions';

@Injectable()
export class TaleImagesService {
  constructor(
    @InjectRepository(TaleImage)
    private readonly repo: Repository<TaleImage>,
  ) {}

  async create(file: Express.Multer.File): Promise<TaleImage> {
    const entity = this.repo.create({
      filename: `${randomUUID()}${extname(fixOriginalName(file.originalname))}`,
      originalName: fixOriginalName(file.originalname),
      data: file.buffer,
      contentType: file.mimetype,
    });
    return this.repo.save(entity);
  }

  async findAll(): Promise<TaleImage[]> {
    return this.repo.find();
  }

  async findOne(id: string): Promise<TaleImage> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new TaleImageNotFoundException();
    return entity;
  }

  async update(id: string, file: Express.Multer.File): Promise<TaleImage> {
    const result = await this.repo.update(id, {
      filename: `${randomUUID()}${extname(fixOriginalName(file.originalname))}`,
      originalName: fixOriginalName(file.originalname),
      data: file.buffer,
      contentType: file.mimetype,
    });
    if (!result.affected) throw new TaleImageNotFoundException();
    return this.findOne(id);
  }

  async getSource(id: string) {
    const entity = await this.repo
      .createQueryBuilder('image')
      .addSelect('image.data')
      .where('image.id = :id', { id })
      .getOne();
    if (!entity?.data) throw new TaleImageNotFoundException();
    return {
      data: entity.data,
      contentType: entity.contentType || resolveMimeType(entity.filename),
    };
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new TaleImageNotFoundException();

    await this.repo.remove(entity);
    return { deleted: true, id };
  }
}
