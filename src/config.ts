import path from 'node:path';

export interface Config {
	port: number;
	dataDir: string;
	databasePath: string;
	uploadsDir: string;
	/** Hostnames the consoles resolve to this server. */
	hosts: {
		discovery: string;
		api: string;
		portal: string;
		ctr: string;
	};
	/** Scheme announced to the console in the discovery document. */
	publicScheme: 'http' | 'https';
	/** Shared secret used by the account server that mints service tokens. */
	serviceTokenSecret: string;
	/**
	 * Accept requests with no (or unverifiable) service token and fall back to a
	 * fixed development account. Never enable this on a public deployment.
	 */
	devAuth: boolean;
	devAuthPid: number;
	/** Communities that accept posts from any title, used by the applet's own composer. */
	whitelist: string;
}

function env(name: string, fallback: string): string {
	const value = process.env[name];
	return value === undefined || value === '' ? fallback : value;
}

function envBool(name: string, fallback: boolean): boolean {
	const value = process.env[name];
	if (value === undefined || value === '') {
		return fallback;
	}
	return value === '1' || value.toLowerCase() === 'true';
}

const dataDir = path.resolve(env('OPENVERSE_DATA_DIR', path.join(process.cwd(), 'data')));

export const config: Config = {
	port: Number(env('PORT', '8080')),
	dataDir,
	databasePath: path.join(dataDir, 'openverse.db'),
	uploadsDir: path.join(dataDir, 'uploads'),
	hosts: {
		discovery: env('DISCOVERY_HOST', 'discovery.olv.nintendo.net'),
		api: env('API_HOST', 'api.olv.nintendo.net'),
		portal: env('PORTAL_HOST', 'portal.olv.nintendo.net'),
		ctr: env('CTR_HOST', 'ctr.olv.nintendo.net')
	},
	publicScheme: env('PUBLIC_SCHEME', 'https') === 'http' ? 'http' : 'https',
	serviceTokenSecret: env('SERVICE_TOKEN_SECRET', 'openverse-development-secret'),
	devAuth: envBool('DEV_AUTH', false),
	devAuthPid: Number(env('DEV_AUTH_PID', '1000000')),
	whitelist: env('WHITELIST', '*')
};
