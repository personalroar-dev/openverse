import './env';

import assert from 'node:assert/strict';
import test from 'node:test';

import { decodeParamPack, encodeParamPack } from '../src/auth/param-pack';
import { createServiceToken, decodeServiceToken } from '../src/auth/token';

test('param pack round trips', () => {
	const encoded = encodeParamPack({ titleId: '000500301001500a', platformId: 0, countryId: 49 });
	const pack = decodeParamPack(encoded);

	assert.ok(pack);
	assert.equal(pack.titleId, '000500301001500a');
	assert.equal(pack.platformId, 0);
	assert.equal(pack.countryId, 49);
	assert.equal(pack.timezoneName, 'UTC');
});

test('param pack decodes a console style header', () => {
	const raw = '\\title_id\\1407375153889280\\platform_id\\1\\region_id\\2\\language_id\\1\\country_id\\49\\';
	const pack = decodeParamPack(Buffer.from(raw, 'utf8').toString('base64'));

	assert.ok(pack);
	assert.equal(pack.titleId, '1407375153889280');
	assert.equal(pack.platformId, 1);
});

test('param pack rejects garbage', () => {
	assert.equal(decodeParamPack('not base64 at all'), null);
	assert.equal(decodeParamPack(''), null);
});

test('service token round trips', () => {
	const issued = new Date(Math.floor(Date.now() / 1000) * 1000);
	const expires = new Date(issued.getTime() + 86_400_000);
	const token = createServiceToken({ pid: 1234567, titleId: '000500301001500a', issued, expires });

	const decoded = decodeServiceToken(token.toString('base64'));

	assert.ok(decoded);
	assert.equal(decoded.pid, 1234567);
	assert.equal(decoded.titleId, '000500301001500a');
	assert.equal(decoded.issued.getTime(), issued.getTime());
	assert.equal(decoded.expires.getTime(), expires.getTime());
});

test('service token rejects tampering, truncation and expiry', () => {
	const token = createServiceToken({
		pid: 1,
		titleId: '000500301001500a',
		issued: new Date(),
		expires: new Date(Date.now() + 60_000)
	});

	const tampered = Buffer.from(token);
	tampered[0] ^= 0xff;
	assert.equal(decodeServiceToken(tampered.toString('base64')), null);

	assert.equal(decodeServiceToken(token.subarray(0, 40).toString('base64')), null);

	const expired = createServiceToken({
		pid: 1,
		titleId: '000500301001500a',
		issued: new Date(Date.now() - 120_000),
		expires: new Date(Date.now() - 60_000)
	});
	assert.equal(decodeServiceToken(expired.toString('base64')), null);
});
