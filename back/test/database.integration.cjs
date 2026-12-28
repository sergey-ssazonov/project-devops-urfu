const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { InitialSchema1744377600000 } = require('../dist/database/migrations/1744377600000-InitialSchema');
const { WordExamplesSplitAndMerge1744464000000 } = require('../dist/database/migrations/1744464000000-WordExamplesSplitAndMerge');
const { ImageDataAndCollation1780400000000 } = require('../dist/database/migrations/1780400000000-ImageDataAndCollation');

function runner(db) {
  return {
    query: async (sql, params) => {
      // PGlite ships without ICU. Exercise all schema/data SQL; Docker PG checks ICU separately.
      if (sql.startsWith('CREATE COLLATION')) return [];
      return (await db.query(sql, params)).rows;
    },
    hasTable: async name => (await db.query('SELECT to_regclass($1) IS NOT NULL AS found', [name])).rows[0].found,
    hasColumn: async (table, column) => (await db.query(`SELECT EXISTS (
      SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name=$2
    ) AS found`, [table, column])).rows[0].found,
  };
}

test('fresh database gets the complete schema; binary images survive separate reads and delete atomically', async () => {
  const db = new PGlite();
  try {
    const sql = runner(db);
    await new InitialSchema1744377600000().up(sql);
    await new WordExamplesSplitAndMerge1744464000000().up(sql);
    await new ImageDataAndCollation1780400000000().up(sql);
    const payload = Buffer.from([0, 1, 2, 255]);
    const { rows: [image] } = await db.query(`INSERT INTO tale_images(filename,"originalName",data,"contentType")
      VALUES ('test.png','test.png',$1,'image/png') RETURNING id`, [payload]);
    const { rows: [read] } = await db.query('SELECT data FROM tale_images WHERE id=$1', [image.id]);
    assert.deepEqual(Buffer.from(read.data), payload);
    await db.query('DELETE FROM tale_images WHERE id=$1', [image.id]);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM tale_images')).rows[0].count, 0);
    assert.equal(await sql.hasColumn('words', 'exampleText'), false);
    assert.equal(await sql.hasTable('word_examples'), true);
  } finally { await db.close(); }
});

test('legacy migration merges UUID words and preserves unique examples, then safely adopts current schema', async () => {
  const db = new PGlite();
  try {
    const sql = runner(db);
    await new InitialSchema1744377600000().up(sql);
    const { rows: [tale] } = await db.query("INSERT INTO tales(name,slug) VALUES ('Сказ','test') RETURNING id");
    await db.query(`INSERT INTO words(word,description,"exampleText","taleId") VALUES
      ('Слово','Описание','Пример 1',$1), ('Слово','Описание','Пример 2',$1), ('Слово','Описание','Пример 1',$1)`, [tale.id]);
    await new WordExamplesSplitAndMerge1744464000000().up(sql);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM words')).rows[0].count, 1);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM word_examples')).rows[0].count, 2);
    await new InitialSchema1744377600000().up(sql);
    await new WordExamplesSplitAndMerge1744464000000().up(sql);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM word_examples')).rows[0].count, 2);
    const { rows: [word] } = await db.query('SELECT id FROM words');
    await assert.rejects(db.transaction(async tx => {
      await tx.query('DELETE FROM word_examples WHERE "wordId"=$1', [word.id]);
      await tx.query(`INSERT INTO word_examples("exampleText","wordId","taleId") VALUES ('Bad',$1,gen_random_uuid())`, [word.id]);
    }));
    assert.equal((await db.query('SELECT count(*)::int AS count FROM word_examples')).rows[0].count, 2);
  } finally { await db.close(); }
});

test('partial existing schema is rejected instead of guessing and dropping data', async () => {
  const db = new PGlite();
  try {
    await db.query('CREATE TABLE words (id uuid)');
    await assert.rejects(new InitialSchema1744377600000().up(runner(db)), /Incomplete existing schema/);
    assert.equal(await runner(db).hasTable('words'), true);
  } finally { await db.close(); }
});
