const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { createReadStream, createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { Pool } = require('pg');
const { seedDemo } = require('./seed-demo.cjs');

const TABLES = ['courses', 'users', 'syllabus_weeks', 'assignments', 'submissions'];

function connectionUrl(connectionString) {
  // PostgreSQL accepts an empty URI host for Unix sockets; WHATWG URL does not.
  return new URL(connectionString.replace(/^(postgres(?:ql)?:\/\/[^/]*@)\//, '$1localhost/'));
}

function databaseName(connectionString) {
  const url = connectionUrl(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Expected PostgreSQL');
  if (!url.username || !(url.searchParams.get('host') || url.hostname)) throw new Error('Explicit DB user and host are required');
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(name)) throw new Error('Invalid database name');
  return name;
}

function poolFor(connectionString) {
  databaseName(connectionString);
  const pool = new Pool({ connectionString: connectionUrl(connectionString).toString(), connectionTimeoutMillis: 10000, options: '-c timezone=UTC' });
  // Never let an idle connection error print a raw connection string.
  pool.on('error', () => {});
  return pool;
}

function clientEnvironment(connectionString, database = databaseName(connectionString)) {
  const url = connectionUrl(connectionString);
  return {
    ...process.env,
    PGHOST: url.searchParams.get('host') || url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: database,
    PGSSLMODE: url.searchParams.get('sslmode') || 'prefer',
    PGCONNECT_TIMEOUT: '10',
    PGOPTIONS: '-c timezone=UTC',
    PGPASSFILE: '/dev/null',
  };
}

async function command(program, args, environment, outputFile) {
  const output = outputFile ? await fs.open(outputFile, 'wx', 0o600) : undefined;
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(program, args, {
        env: environment, stdio: ['ignore', output ? output.fd : 'pipe', 'pipe'],
      });
      let stdout = '';
      if (!output) child.stdout.on('data', (chunk) => { stdout += chunk; });
      // Error text can contain connection details. Report only the program and code.
      child.stderr.resume();
      child.on('error', () => reject(new Error(`${program} could not start`)));
      child.on('close', (code) => code === 0
        ? resolve(stdout)
        : reject(new Error(`${program} failed (${code})`)));
    });
  } finally {
    if (output) await output.close();
  }
}

async function fingerprints(client) {
  const result = {};
  for (const table of TABLES) {
    const hash = createHash('sha256');
    let after = -2147483649;
    let count = 0;
    while (true) {
      const { rows } = await client.query(
        `SELECT id, md5(to_jsonb(t)::text) AS digest FROM ${table} t WHERE id > $1::bigint ORDER BY id LIMIT 1000`,
        [after]
      );
      if (!rows.length) break;
      for (const row of rows) hash.update(`${row.id}:${row.digest}\n`);
      count += rows.length;
      after = rows[rows.length - 1].id;
    }
    result[table] = { rows: count, sha256: hash.digest('hex') };
  }
  return result;
}

async function fileHashes(filename) {
  const sha256 = createHash('sha256');
  const md5 = createHash('md5');
  for await (const chunk of createReadStream(filename)) {
    sha256.update(chunk);
    md5.update(chunk);
  }
  return { sha256: sha256.digest('hex'), md5Hash: md5.digest('base64') };
}

function validateObject(object) {
  if (!/^backups\/[a-zA-Z0-9/_\-.]+\.dump$/.test(object) || object.includes('..')) {
    throw new Error('Expected a backup object under backups/ ending in .dump');
  }
}

class GoogleStorage {
  constructor(bucket, request = fetch) {
    if (!/^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/.test(bucket || '')) throw new Error('Invalid backup bucket');
    this.bucket = bucket;
    this.request = request;
  }

  async headers() {
    const response = await this.request(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(10000) }
    );
    if (!response.ok) throw new Error('Runtime identity is unavailable');
    const { access_token: token } = await response.json();
    if (!token) throw new Error('Runtime identity is unavailable');
    return { Authorization: `Bearer ${token}` };
  }

  async privateHeaders() {
    const headers = await this.headers();
    const response = await this.request(
      `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(this.bucket)}?fields=iamConfiguration`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (!response.ok) throw new Error('Cannot verify backup bucket privacy');
    const { iamConfiguration: policy } = await response.json();
    if (policy?.publicAccessPrevention !== 'enforced' || policy?.uniformBucketLevelAccess?.enabled !== true) {
      throw new Error('Backup bucket must enforce public access prevention and uniform access');
    }
    return headers;
  }

  async upload(object, filename, metadata, md5Hash) {
    validateObject(object);
    const boundary = randomUUID();
    const body = Readable.from((async function* () {
      yield `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`;
      yield JSON.stringify({ name: object, contentType: 'application/octet-stream', md5Hash, metadata });
      yield `\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`;
      yield* createReadStream(filename);
      yield `\r\n--${boundary}--\r\n`;
    })());
    const response = await this.request(
      `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(this.bucket)}/o?uploadType=multipart&ifGenerationMatch=0`,
      { method: 'POST', headers: { ...await this.privateHeaders(), 'Content-Type': `multipart/related; boundary=${boundary}` },
        body, duplex: 'half', signal: AbortSignal.timeout(300000) }
    );
    if (!response.ok) throw new Error('Backup upload failed (existing objects are never overwritten)');
    const uploaded = await response.json();
    if (uploaded.name !== object || uploaded.md5Hash !== md5Hash) throw new Error('Backup upload checksum mismatch');
  }

  async download(object, filename) {
    validateObject(object);
    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(this.bucket)}/o/${encodeURIComponent(object)}`;
    const headers = await this.privateHeaders();
    const info = await this.request(`${url}?fields=generation,metadata`, { headers, signal: AbortSignal.timeout(10000) });
    if (!info.ok) throw new Error('Backup metadata is unavailable');
    const metadata = await info.json();
    if (!/^\d+$/.test(metadata.generation || '')) throw new Error('Invalid backup generation');
    const response = await this.request(`${url}?alt=media&generation=${metadata.generation}`, {
      headers, signal: AbortSignal.timeout(300000),
    });
    if (!response.ok || !response.body) throw new Error('Backup download failed');
    await pipeline(Readable.fromWeb(response.body), createWriteStream(filename, { flags: 'wx', mode: 0o600 }));
    return metadata.metadata;
  }
}

async function initialize(connectionString, password, appUser) {
  // Validate before any database writes, including missing demo credentials.
  if (!password || password.length < 8 || Buffer.byteLength(password) > 72) throw new Error('A valid demo password is required');
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(appUser || '')) throw new Error('DB_APP_USER is required');
  const pool = poolFor(connectionString);
  let client;
  try {
    client = await pool.connect();
    const version = await client.query("SELECT current_setting('server_version_num')::int / 10000 AS major");
    if (version.rows[0].major !== 16) throw new Error('PostgreSQL 16 is required');
    await client.query("SELECT pg_advisory_lock(hashtext('coursehub-initialize'))");
    await client.query('BEGIN');
    await client.query(await fs.readFile(path.join(__dirname, 'init.sql'), 'utf8'));
    const role = `"${appUser}"`;
    await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
    for (const table of TABLES) {
      await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.${table} TO ${role}`);
      await client.query(`GRANT USAGE, SELECT ON SEQUENCE public.${table}_id_seq TO ${role}`);
      const { rows: [privileges] } = await client.query(
        `SELECT (has_table_privilege($1, $2, 'SELECT')
                 AND has_table_privilege($1, $2, 'INSERT')
                 AND has_table_privilege($1, $2, 'UPDATE')
                 AND has_table_privilege($1, $2, 'DELETE')
                 AND has_schema_privilege($1, 'public', 'USAGE')) AS table_ok,
                (has_sequence_privilege($1, $3, 'USAGE')
                 AND has_sequence_privilege($1, $3, 'SELECT')) AS sequence_ok`,
        [appUser, `public.${table}`, `public.${table}_id_seq`]
      );
      if (!privileges.table_ok || !privileges.sequence_ok) throw new Error('Application DB grants are incomplete');
    }
    await client.query('COMMIT');
    await client.query(await fs.readFile(path.join(__dirname, 'seed.sql'), 'utf8'));
    await seedDemo({ connectionString: connectionUrl(connectionString).toString(), password });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    if (client) {
      await client.query("SELECT pg_advisory_unlock(hashtext('coursehub-initialize'))").catch(() => {});
      client.release();
    }
    await pool.end();
  }
}

async function backup(connectionString, storage, object) {
  validateObject(object);
  const environment = clientEnvironment(connectionString);
  if (!/\b16\./.test(await command('pg_dump', ['--version'], environment))) throw new Error('PostgreSQL 16 tools are required');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'coursehub-backup-'));
  const filename = path.join(directory, 'database.dump');
  const pool = poolFor(connectionString);
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { rows: [snapshot] } = await client.query('SELECT pg_export_snapshot() AS id');
    const tables = await fingerprints(client);
    await command('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', `--snapshot=${snapshot.id}`], environment, filename);
    await client.query('COMMIT');
    const hashes = await fileHashes(filename);
    await storage.upload(object, filename, {
      sha256: hashes.sha256,
      manifest: JSON.stringify({ version: 1, database: databaseName(connectionString), tables }),
    }, hashes.md5Hash);
    return { object, tables };
  } finally {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
    await pool.end();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

async function restore(connectionString, storage, object, target) {
  validateObject(object);
  const source = databaseName(connectionString);
  if (!/^[a-z][a-z0-9_]{0,44}_restore_test$/.test(target || '') || target === source) {
    throw new Error('Restore requires a different database ending in _restore_test');
  }
  const environment = clientEnvironment(connectionString);
  if (!/\b16\./.test(await command('pg_restore', ['--version'], environment))) throw new Error('PostgreSQL 16 tools are required');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'coursehub-restore-'));
  const filename = path.join(directory, 'database.dump');
  let restored;
  try {
    const metadata = await storage.download(object, filename);
    if (!metadata || !/^[a-f0-9]{64}$/.test(metadata.sha256 || '') || (await fileHashes(filename)).sha256 !== metadata.sha256) {
      throw new Error('Backup checksum mismatch');
    }
    const manifest = JSON.parse(metadata.manifest);
    if (manifest.version !== 1 || manifest.database !== source || !manifest.tables) throw new Error('Invalid backup manifest');
    // createdb fails if the target exists. No DROP or --clean operation is used.
    await command('createdb', ['--maintenance-db=postgres', '--', target], environment);
    await command('pg_restore', ['--exit-on-error', '--no-owner', '--no-privileges', `--dbname=${target}`, filename], environment);
    const url = connectionUrl(connectionString);
    url.pathname = `/${target}`;
    restored = poolFor(url.toString());
    const client = await restored.connect();
    try {
      const tables = await fingerprints(client);
      if (JSON.stringify(tables) !== JSON.stringify(manifest.tables)) throw new Error('Restored table fingerprints do not match');
      for (const table of TABLES) {
        const { rows: [sequence] } = await client.query(`SELECT last_value::text, is_called FROM ${table}_id_seq`);
        const { rows: [maximum] } = await client.query(`SELECT COALESCE(MAX(id), 0)::text AS id FROM ${table}`);
        if (BigInt(sequence.last_value) < BigInt(maximum.id) || (!sequence.is_called && sequence.last_value === maximum.id)) {
          throw new Error('Restored sequence would generate duplicate IDs');
        }
      }
      return { target, tables };
    } finally {
      client.release();
    }
  } finally {
    if (restored) await restored.end();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

async function main() {
  const action = process.env.DB_OPERATION || process.argv[2] || 'help';
  if (action === 'help') {
    console.log('Operations: initialize, backup, restore. Supply configuration through environment variables.');
    return;
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  let result;
  if (action === 'initialize') {
    await initialize(connectionString, process.env.SEED_DEMO_PASSWORD, process.env.DB_APP_USER);
    result = { operation: action, status: 'complete' };
  } else if (action === 'backup' || action === 'restore') {
    const storage = new GoogleStorage(process.env.DB_BACKUP_BUCKET);
    result = action === 'backup'
      ? await backup(connectionString, storage, process.env.DB_BACKUP_OBJECT)
      : await restore(connectionString, storage, process.env.DB_BACKUP_OBJECT, process.env.DB_RESTORE_DATABASE);
  } else {
    throw new Error('Unknown database operation');
  }
  console.log(JSON.stringify({ ...result, status: 'complete' }));
}

if (require.main === module) {
  main().catch(() => {
    console.error('Database operation failed. Check job configuration, permissions, PostgreSQL 16, backup integrity and an unused restore target. Credentials and database error details are withheld.');
    process.exitCode = 1;
  });
}

module.exports = { initialize, backup, restore, fingerprints, GoogleStorage, databaseName, clientEnvironment };
