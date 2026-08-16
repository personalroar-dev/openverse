import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from '../config';

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.uploadsDir, { recursive: true });

export const db = new Database(config.databasePath);

export function migrate(): void {
	const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
	db.exec(schema);
}
