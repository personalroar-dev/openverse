import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { consoleAuth } from './auth/middleware';
import { config } from './config';
import { migrate } from './db';
import { imagePath } from './lib/images';
import { errorXml } from './lib/xml';
import { apiRouter } from './services/api/router';
import { discoveryRouter } from './services/discovery/router';
import { createWebRouter } from './services/portal/router';
import type { Request } from 'express';

/**
 * Views and static assets are not compiled, so walk up from this module until
 * the directory holding them is found (src/ when running through tsx,
 * dist/src/ after a build).
 */
function findProjectRoot(): string {
	let directory = __dirname;

	for (let depth = 0; depth < 5; depth += 1) {
		if (fs.existsSync(path.join(directory, 'views'))) {
			return directory;
		}
		directory = path.dirname(directory);
	}

	throw new Error('unable to locate the project root containing views/');
}

const projectRoot = findProjectRoot();

export type ServiceKind = 'discovery' | 'api' | 'portal' | 'ctr';

/**
 * Consoles reach every service on the same TLS port and distinguish them by
 * hostname. Locally there is no DNS redirection, so unknown hosts fall back to
 * the console's user agent (3DS gets the small screen UI) and paths under
 * /v1/ are treated as the XML API.
 */
export function resolveService(request: Request): ServiceKind {
	const host = (request.hostname || '').toLowerCase();

	if (host === config.hosts.discovery.toLowerCase()) {
		return 'discovery';
	}
	if (host === config.hosts.api.toLowerCase()) {
		return 'api';
	}
	if (host === config.hosts.portal.toLowerCase()) {
		return 'portal';
	}
	if (host === config.hosts.ctr.toLowerCase()) {
		return 'ctr';
	}

	if (request.path.startsWith('/v1/endpoint')) {
		return 'discovery';
	}
	if (request.path.startsWith('/v1/')) {
		return 'api';
	}

	return (request.get('user-agent') ?? '').includes('Nintendo 3DS') ? 'ctr' : 'portal';
}

export function createApp(): express.Express {
	migrate();

	const app = express();

	app.set('view engine', 'ejs');
	app.set('views', path.join(projectRoot, 'views'));
	app.set('trust proxy', true);
	app.disable('x-powered-by');

	app.use(express.urlencoded({ extended: false, limit: '4mb' }));
	app.use(express.json({ limit: '1mb' }));
	app.use(cookieParser());
	app.use(consoleAuth);

	app.get('/images/:prefix/:name', (request, response) => {
		const file = imagePath(request.params.prefix, request.params.name);
		if (!file || !fs.existsSync(file)) {
			response.sendStatus(404);
			return;
		}
		response.sendFile(file);
	});

	const portalRouter = createWebRouter('portal');
	const ctrRouter = createWebRouter('ctr');
	const portalAssets = express.static(path.join(projectRoot, 'public', 'portal'));
	const ctrAssets = express.static(path.join(projectRoot, 'public', 'ctr'));

	app.use((request, response, next) => {
		switch (resolveService(request)) {
			case 'discovery':
				discoveryRouter(request, response, next);
				return;
			case 'api':
				apiRouter(request, response, next);
				return;
			case 'ctr':
				ctrAssets(request, response, () => ctrRouter(request, response, next));
				return;
			default:
				portalAssets(request, response, () => portalRouter(request, response, next));
		}
	});

	app.use((request, response) => {
		if (request.path.startsWith('/v1/')) {
			response.status(404).type('application/xml').send(errorXml(404, 'NOT_FOUND'));
			return;
		}
		const flavour = resolveService(request) === 'ctr' ? 'ctr' : 'portal';
		response.status(404).render(`${flavour}/error`, { code: 404, message: 'Page not found.', title: 'Not found' });
	});

	return app;
}

if (require.main === module) {
	const app = createApp();
	app.listen(config.port, () => {
		console.log(`Openverse listening on port ${config.port}`);
		console.log(`  discovery: ${config.publicScheme}://${config.hosts.discovery}/v1/endpoint`);
		console.log(`  api:       ${config.publicScheme}://${config.hosts.api}`);
		console.log(`  portal:    ${config.publicScheme}://${config.hosts.portal}`);
		console.log(`  3ds:       ${config.publicScheme}://${config.hosts.ctr}`);
	});
}
