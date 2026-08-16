import express from 'express';
import { config } from '../../config';
import { buildXml } from '../../lib/xml';

export const discoveryRouter = express.Router();

/**
 * The applet asks for this before it opens its browser; the hosts we answer
 * with are the ones it then loads over TLS.
 */
discoveryRouter.get('/v1/endpoint', (request, response) => {
	response.type('application/xml');
	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		endpoint: {
			host: config.hosts.api,
			api_host: config.hosts.api,
			portal_host: config.hosts.portal,
			n3ds_host: config.hosts.ctr
		}
	}));
});

discoveryRouter.get('/v1/status', (request, response) => {
	response.type('application/xml');
	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		status: 'ok'
	}));
});
