import { readFile, realpath } from 'fs/promises';
import { resolve, relative, isAbsolute, sep } from 'path';
import database from './data-source';
import { resolveMimeType } from '../core/utils/resolve-mimetype';

async function main() {
  const directory = process.env.LEGACY_IMAGES_PATH;
  if (!directory)
    throw new Error('Set LEGACY_IMAGES_PATH to the old tale-images directory');
  const root = await realpath(resolve(directory));
  await database.initialize();
  try {
    const rows = await database.query(
      'SELECT id, filename FROM tale_images WHERE data IS NULL ORDER BY id',
    );
    for (const row of rows) {
      const filePath = await realpath(resolve(root, row.filename));
      const within = relative(root, filePath);
      if (
        isAbsolute(within) ||
        within === '..' ||
        within.startsWith(`..${sep}`)
      ) {
        throw new Error('Legacy filename escapes the import directory');
      }
      const data = await readFile(filePath);
      await database.query(
        'UPDATE tale_images SET data = $1, "contentType" = $2 WHERE id = $3 AND data IS NULL',
        [data, resolveMimeType(row.filename), row.id],
      );
      console.log(JSON.stringify({ event: 'image_imported', id: row.id }));
    }
    console.log(
      JSON.stringify({ event: 'image_import_complete', count: rows.length }),
    );
  } finally {
    await database.destroy();
  }
}
main().catch(() => {
  console.error(
    'Image import failed; check the database, migration state and source directory. Re-run after fixing.',
  );
  process.exitCode = 1;
});
