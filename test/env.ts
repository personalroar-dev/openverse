import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Imported first by every test file so the config module picks up a throwaway
 * data directory instead of the developer's database.
 */
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openverse-test-'));

process.env.OPENVERSE_DATA_DIR = dataDir;
process.env.SERVICE_TOKEN_SECRET = 'test-secret';
process.env.PUBLIC_SCHEME = 'http';

process.on('exit', () => {
	fs.rmSync(dataDir, { recursive: true, force: true });
});

export { dataDir };
