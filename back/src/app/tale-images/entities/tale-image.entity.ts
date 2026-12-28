import { Exclude } from 'class-transformer';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('tale_images')
export class TaleImage {
  @PrimaryGeneratedColumn('uuid')
  readonly id: string;

  @Column()
  filename: string;

  @Column()
  originalName: string;

  @Exclude()
  @Column({ type: 'bytea', nullable: true, select: false })
  data: Buffer;

  @Column({ type: 'varchar', nullable: true })
  contentType: string;
}
