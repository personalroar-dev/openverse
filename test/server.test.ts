import './env';

import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';

import { encodeParamPack } from '../src/auth/param-pack';
import { createServiceToken } from '../src/auth/token';
import { config } from '../src/config';
import { createApp } from '../src/index';
import { createCommunity } from '../src/models/communities';
import { createPost } from '../src/models/posts';
import { ensureUser } from '../src/models/users';

const WII_U_AGENT = 'Mozilla/5.0 (Nintendo WiiU) AppleWebKit/536.30 (KHTML, like Gecko) NX/3.0.4.2.12 NintendoBrowser/4.3.1.11264.US';
const CTR_AGENT = 'Mozilla/5.0 (Nintendo 3DS; U; ; en) Version/1.7566.EU';

let server: http.Server;
let origin: string;
let communityId: number;
let postId: string;

function consoleHeaders(platform: 0 | 1, pid: number): Record<string, string> {
	const titleId = platform === 1 ? '000400300000a902' : '000500301001500a';
	return {
		'x-nintendo-servicetoken': createServiceToken({
			pid,
			titleId,
			issued: new Date(),
			expires: new Date(Date.now() + 3_600_000)
		}).toString('base64'),
		'x-nintendo-parampack': encodeParamPack({ titleId, platformId: platform }),
		'user-agent': platform === 1 ? CTR_AGENT : WII_U_AGENT
	};
}

function get(path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
	return request('GET', path, headers);
}

/**
 * Uses node:http rather than fetch because the tests need to set the Host
 * header, which is how the consoles pick a service and which fetch forbids.
 */
function request(
	method: string,
	path: string,
	headers: Record<string, string> = {},
	body?: string
): Promise<{ status: number; body: string }> {
	return new Promise((resolve, reject) => {
		const outgoing = http.request(`${origin}${path}`, { method, headers }, response => {
			let payload = '';
			response.setEncoding('utf8');
			response.on('data', chunk => {
				payload += chunk;
			});
			response.on('end', () => resolve({ status: response.statusCode ?? 0, body: payload }));
		});

		outgoing.on('error', reject);
		if (body !== undefined) {
			outgoing.write(body);
		}
		outgoing.end();
	});
}

before(async () => {
	const app = createApp();
	server = http.createServer(app);
	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));

	const address = server.address();
	assert.ok(address && typeof address === 'object');
	origin = `http://127.0.0.1:${address.port}`;

	const author = ensureUser({ pid: 1000042, username: 'tester', screenName: 'Tester' });
	const community = createCommunity({
		name: 'Test Community',
		description: 'For tests.',
		titleIds: '000500301001500a',
		platform: 2
	});
	communityId = community.id;
	postId = createPost({
		communityId,
		pid: author.pid,
		body: 'Hello from the test suite',
		platformId: 0
	}).id;
});

after(() => {
	server.close();
});

test('discovery advertises every console host', async () => {
	const response = await get('/v1/endpoint', { host: config.hosts.discovery });

	assert.equal(response.status, 200);
	assert.match(response.body, /<has_error>0<\/has_error>/);
	assert.match(response.body, new RegExp(`<portal_host>${config.hosts.portal}</portal_host>`));
	assert.match(response.body, new RegExp(`<n3ds_host>${config.hosts.ctr}</n3ds_host>`));
	assert.match(response.body, new RegExp(`<api_host>${config.hosts.api}</api_host>`));
});

test('api lists communities as xml', async () => {
	const response = await get('/v1/communities', {
		host: config.hosts.api,
		...consoleHeaders(0, 1000042)
	});

	assert.equal(response.status, 200);
	assert.match(response.body, /<community>/);
	assert.match(response.body, /<name>Test Community<\/name>/);
});

test('api serves community posts and the activity pseudo community', async () => {
	const headers = { host: config.hosts.api, ...consoleHeaders(0, 1000042) };

	const community = await get(`/v1/communities/${communityId}/posts?with_mii=1`, headers);
	assert.equal(community.status, 200);
	assert.match(community.body, /Hello from the test suite/);
	assert.match(community.body, /<mii_face_url>/);

	const activity = await get('/v1/communities/0/posts', headers);
	assert.equal(activity.status, 200);
	assert.match(activity.body, /Hello from the test suite/);
});

test('api rejects unauthenticated writes', async () => {
	const response = await request('POST', `/v1/posts/${postId}/empathies`, { host: config.hosts.api });

	assert.equal(response.status, 401);
	assert.match(response.body, /BAD_TOKEN/);
});

test('api accepts a post from a console and counts empathy', async () => {
	const headers = { host: config.hosts.api, ...consoleHeaders(0, 1000042) };

	const created = await request(
		'POST',
		'/v1/posts',
		{ ...headers, 'content-type': 'application/x-www-form-urlencoded' },
		new URLSearchParams({ body: 'Posted from a console', community_id: String(communityId) }).toString()
	);
	assert.equal(created.status, 200);
	assert.match(created.body, /Posted from a console/);

	const empathy = await request('POST', `/v1/posts/${postId}/empathies`, headers);
	assert.equal(empathy.status, 200);
	assert.match(empathy.body, /<empathy_count>1<\/empathy_count>/);
});

test('api reports missing posts and communities', async () => {
	const headers = { host: config.hosts.api };

	assert.equal((await get('/v1/posts/does-not-exist', headers)).status, 404);
	assert.equal((await get('/v1/communities/424242/posts', headers)).status, 404);
});

test('wii u portal renders the feed for a console', async () => {
	const response = await get('/', { host: config.hosts.portal, ...consoleHeaders(0, 1000042) });

	assert.equal(response.status, 200);
	assert.match(response.body, /Hello from the test suite/);
	assert.match(response.body, /portal\.css/);
});

test('3ds portal renders its own narrow templates', async () => {
	const response = await get('/', { host: config.hosts.ctr, ...consoleHeaders(1, 1000043) });

	assert.equal(response.status, 200);
	assert.match(response.body, /ctr\.css/);
	assert.equal(response.body.includes('portal.css'), false);
});

test('portal assets avoid syntax legacy console browsers cannot parse', async () => {
	const scripts = [
		await get('/js/portal.js', { host: config.hosts.portal }),
		await get('/js/ctr.js', { host: config.hosts.ctr })
	];

	for (const script of scripts) {
		assert.equal(script.status, 200);

		const code = script.body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
		assert.equal(/=>|\bconst\b|\blet\b|\bfetch\(/.test(code), false);
	}
});

test('community pages and post pages render', async () => {
	const headers = { host: config.hosts.portal, ...consoleHeaders(0, 1000042) };

	const community = await get(`/titles/${communityId}`, headers);
	assert.equal(community.status, 200);
	assert.match(community.body, /Test Community/);

	const post = await get(`/posts/${postId}`, headers);
	assert.equal(post.status, 200);
	assert.match(post.body, /Hello from the test suite/);
});

test('unknown hosts fall back to the right service by user agent', async () => {
	const ctr = await get('/', { host: 'openverse.example.com', 'user-agent': CTR_AGENT });
	assert.match(ctr.body, /ctr\.css/);

	const wiiu = await get('/', { host: 'openverse.example.com', 'user-agent': WII_U_AGENT });
	assert.match(wiiu.body, /portal\.css/);
});
