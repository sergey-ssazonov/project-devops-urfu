import { BadRequestException, NestInterceptor, Type } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

export function ImageFileInterceptor(
  fieldName = 'file',
  _folder = 'tale-images',
  maxSizeMb = 10,
): Type<NestInterceptor> {
  return FileInterceptor(fieldName, {
    storage: memoryStorage(),
    limits: { fileSize: maxSizeMb * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!file.mimetype?.startsWith('image/'))
        return cb(
          new BadRequestException('Only image files are allowed'),
          false,
        );
      cb(null, true);
    },
  });
}
