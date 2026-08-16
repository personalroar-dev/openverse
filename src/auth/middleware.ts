import { config } from '../config';
import { decodeParamPack } from './param-pack';
import { decodeServiceToken } from './token';
import { ensureUser } from '../models/users';
import type { RequestHandler } from 'express';
import type { ParamPack } from './param-pack';
import type { UserRow } from '../models/types';

declare module 'express-serve-static-core' {
	interface Request {
		paramPack: ParamPack | null;
		user: UserRow | null;
		/** 0 = Wii U, 1 = 3DS. Derived from the ParamPack, falling back to the user agent. */
		platformId: number;
		isConsole: boolean;
	}
}

export function detectPlatform(userAgent: string, paramPack: ParamPack | null): number {
	if (paramPack) {
		return paramPack.platformId === 1 ? 1 : 0;
	}
	return userAgent.includes('Nintendo 3DS') ? 1 : 0;
}

/**
 * Resolves the console identity from the headers the Miiverse applet sends.
 * Never rejects on its own: routers decide whether an anonymous request is fine
 * (guest browsing) or should be turned into an error page.
 */
export const consoleAuth: RequestHandler = (request, response, next) => {
	const userAgent = request.get('user-agent') ?? '';
	const paramPackHeader = request.get('x-nintendo-parampack');
	const serviceTokenHeader = request.get('x-nintendo-servicetoken');

	request.paramPack = paramPackHeader ? decodeParamPack(paramPackHeader) : null;
	request.platformId = detectPlatform(userAgent, request.paramPack);
	request.isConsole = userAgent.includes('Nintendo WiiU') || userAgent.includes('Nintendo 3DS');
	request.user = null;

	const token = serviceTokenHeader ? decodeServiceToken(serviceTokenHeader) : null;
	if (token) {
		request.user = ensureUser({
			pid: token.pid,
			username: `user-${token.pid}`,
			countryId: request.paramPack?.countryId,
			languageId: request.paramPack?.languageId
		});
	} else if (config.devAuth) {
		request.user = ensureUser({
			pid: config.devAuthPid,
			username: `dev-${config.devAuthPid}`,
			screenName: 'Devveloper'
		});
	}

	response.setHeader('X-Nintendo-WhiteList', config.whitelist);
	next();
};
