import { ApiProperty } from '@nestjs/swagger';
import { Expose, plainToInstance, Transform, Type } from 'class-transformer';
import { TaleRdo } from '../../tales/rdo/tale.rdo';

export class WordExampleRdo {
  @Expose()
  @ApiProperty({ example: 'На Урале малахит добывали...' })
  exampleText: string;

  @Expose()
  @ApiProperty({ type: () => TaleRdo })
  @Type(() => TaleRdo)
  @Transform(({ value }) =>
    value
      ? plainToInstance(TaleRdo, value, { excludeExtraneousValues: true })
      : value,
  )
  tale: TaleRdo;
}
