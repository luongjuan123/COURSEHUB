const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { Pool } = require('pg');
const { initialize, backup, restore, fingerprints, GoogleStorage, databaseName, clientEnvironment } = require('./operations.cjs');

test('Unix socket connection parsing does not put credentials in command arguments', () => {
  const uri = 'postgresql://fixture:placeholder@/coursehub?host=/cloudsql/project:region:instance';
  assert.equal(databaseName(uri), 'coursehub');
  const environment = clientEnvironment(uri);
  assert.equal(environment.PGHOST, '/cloudsql/project:region:instance');
  assert.equal(environment.PGUSER, 'fixture');
  assert.equal(environment.PGPASSWORD, 'placeholder');
});

test('Google Storage adapter requests a runtime identity and immutable, checksummed upload', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'coursehub-storage-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const filename = path.join(directory, 'fixture.dump');
  const bytes = Buffer.from('disposable fixture, not database credentials');
  await fs.writeFile(filename, bytes, { mode: 0o600 });
  const md5Hash = createHash('md5').update(bytes).digest('base64');
  let uploaded = false;
  const storage = new GoogleStorage('fixture-backup-bucket', async (url, options) => {
    if (url.startsWith('http://metadata.google.internal/')) {
      assert.equal(options.headers['Metadata-Flavor'], 'Google');
      return Response.json({ access_token: 'fixture-token-not-a-real-credential' });
    }
    if (url.endsWith('?fields=iamConfiguration')) {
      return Response.json({ iamConfiguration: { publicAccessPrevention: 'enforced', uniformBucketLevelAccess: { enabled: true } } });
    }
    assert.match(url, /ifGenerationMatch=0/);
    assert.equal(options.headers.Authorization, 'Bearer fixture-token-not-a-real-credential');
    const chunks = [];
    for await (const chunk of options.body) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks);
    assert.equal(body.includes(bytes), true);
    assert.equal(body.includes(Buffer.from(md5Hash)), true);
    uploaded = true;
    return Response.json({ name: 'backups/fixture.dump', md5Hash });
  });
  await storage.upload('backups/fixture.dump', filename, { sha256: 'a'.repeat(64) }, md5Hash);
  assert.equal(uploaded, true);
});

test('Storage download pins the object generation and writes a private file', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'coursehub-download-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const filename = path.join(directory, 'fixture.dump');
  const bytes = Buffer.from('generation-pinned fixture');
  const metadata = { sha256: 'a'.repeat(64), manifest: '{}' };
  const storage = new GoogleStorage('fixture-backup-bucket', async (url) => {
    if (url.startsWith('http://metadata.google.internal/')) {
      return Response.json({ access_token: 'fixture-token-not-a-real-credential' });
    }
    if (url.endsWith('?fields=iamConfiguration')) {
      return Response.json({ iamConfiguration: { publicAccessPrevention: 'enforced', uniformBucketLevelAccess: { enabled: true } } });
    }
    if (url.includes('?fields=')) return Response.json({ generation: '42', metadata });
    assert.match(url, /alt=media&generation=42$/);
    return new Response(bytes);
  });
  assert.deepEqual(await storage.download('backups/fixture.dump', filename), metadata);
  assert.deepEqual(await fs.readFile(filename), bytes);
  assert.equal((await fs.stat(filename)).mode & 0o777, 0o600);
});

test('A public or unverifiable backup bucket is refused before data upload', async () => {
  let postCalled = false;
  const storage = new GoogleStorage('fixture-backup-bucket', async (url, options) => {
    if (url.startsWith('http://metadata.google.internal/')) {
      return Response.json({ access_token: 'fixture-token-not-a-real-credential' });
    }
    if (options.method === 'POST') postCalled = true;
    return Response.json({ iamConfiguration: { publicAccessPrevention: 'inherited', uniformBucketLevelAccess: { enabled: false } } });
  });
  await assert.rejects(storage.upload('backups/fixture.dump', '/not-read', {}, 'unused'), /public access prevention/);
  assert.equal(postCalled, false);
});

test('Real PostgreSQL 16 initialize, snapshot backup and isolated restore', async (t) => {
  assert.equal(process.env.COURSEHUB_DB_TEST, '1', 'Enable tests only for a disposable database');
  const connectionString = process.env.DATABASE_URL;
  assert.match(databaseName(connectionString), /(_ci|_test)$/);
  const pool = new Pool({ connectionString });
  t.after(() => pool.end());
  const objects = new Map();
  const storage = {
    async upload(object, filename, metadata, md5Hash) {
      assert.equal(objects.has(object), false, 'Never overwrite an existing backup');
      const bytes = await fs.readFile(filename);
      assert.equal(createHash('md5').update(bytes).digest('base64'), md5Hash);
      objects.set(object, { bytes, metadata: structuredClone(metadata) });
    },
    async download(object, filename) {
      const item = objects.get(object);
      await fs.writeFile(filename, item.bytes, { flag: 'wx', mode: 0o600 });
      return structuredClone(item.metadata);
    },
  };

  await t.test('initialize creates all schema, sample data and demo accounts on an empty DB', async () => {
    const password = randomBytes(24).toString('hex');
    await pool.query('CREATE ROLE coursehub_app NOLOGIN NOCREATEDB');
    await initialize(connectionString, password, 'coursehub_app');
    const before = await fingerprints(pool);
    assert.equal(before.courses.rows, 4);
    assert.equal(before.syllabus_weeks.rows, 40);
    assert.equal(before.assignments.rows, 18);
    assert.equal(before.users.rows, 2);
    assert.equal(before.submissions.rows, 2);
    await initialize(connectionString, randomBytes(24).toString('hex'), 'coursehub_app');
    assert.deepEqual(await fingerprints(pool), before);
  });

  await t.test('the separate application role can read and write without CREATEDB', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE coursehub_app');
      for (const table of ['courses', 'users', 'syllabus_weeks', 'assignments', 'submissions']) {
        await client.query(`SELECT COUNT(*) FROM ${table}`);
      }
      const { rows: [created] } = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ('Permission fixture', 'permission@example.invalid', 'not-a-login-hash', 'STUDENT') RETURNING id`
      );
      await client.query('UPDATE users SET full_name = $1 WHERE id = $2', ['Changed fixture', created.id]);
      await client.query('DELETE FROM users WHERE id = $1', [created.id]);
      await client.query('ROLLBACK');
      const { rows: [role] } = await client.query("SELECT rolcreatedb FROM pg_roles WHERE rolname = 'coursehub_app'");
      assert.equal(role.rolcreatedb, false);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });

  let expected;
  await t.test('backup stores a custom-format archive and a matching snapshot manifest', async () => {
    expected = await fingerprints(pool);
    const result = await backup(connectionString, storage, 'backups/valid.dump');
    assert.deepEqual(result.tables, expected);
    assert.equal(objects.get('backups/valid.dump').bytes.subarray(0, 5).toString(), 'PGDMP');
    // Source writes after the backup must not change the restored snapshot.
    await pool.query("UPDATE users SET full_name = 'Edited after backup' WHERE role = 'STUDENT'");
  });

  await t.test('restore verifies all rows and sequences in a separate new database', async () => {
    const result = await restore(connectionString, storage, 'backups/valid.dump', 'coursehub_ops_restore_test');
    assert.deepEqual(result.tables, expected);
    assert.notDeepEqual(await fingerprints(pool), expected);
    await assert.rejects(restore(connectionString, storage, 'backups/valid.dump', 'coursehub_ops_restore_test'), /createdb failed/);
  });

  await t.test('tampered archives are rejected before creating any database', async () => {
    const valid = objects.get('backups/valid.dump');
    objects.set('backups/tampered.dump', { ...valid, bytes: Buffer.from('corrupted archive') });
    await assert.rejects(restore(connectionString, storage, 'backups/tampered.dump', 'tampered_restore_test'), /checksum mismatch/);
    const { rows } = await pool.query("SELECT 1 FROM pg_database WHERE datname = 'tampered_restore_test'");
    assert.equal(rows.length, 0);
  });

  await t.test('invalid/live targets and missing passwords are refused', async () => {
    await assert.rejects(restore(connectionString, storage, 'backups/valid.dump', databaseName(connectionString)), /different database/);
    await assert.rejects(initialize(connectionString, '', 'coursehub_app'), /password/);
    await assert.rejects(backup(connectionString, storage, '../outside.dump'), /backup object/);
  });
});
