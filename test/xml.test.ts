import './env';

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildXml, errorXml } from '../src/lib/xml';
import { oliveDate } from '../src/lib/olive';

test('builds nested documents', () => {
	const xml = buildXml('result', {
		has_error: 0,
		endpoint: { host: 'api.example.com', portal_host: 'portal.example.com' }
	});

	assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
	assert.match(xml, /<endpoint><host>api\.example\.com<\/host>/);
});

test('repeats array members as sibling elements', () => {
	const xml = buildXml('people', { person: [{ pid: 1 }, { pid: 2 }] });

	assert.match(xml, /<person><pid>1<\/pid><\/person><person><pid>2<\/pid><\/person>/);
});

test('escapes markup in values', () => {
	const xml = buildXml('post', { body: '<script>"cash & carry"</script>' });

	assert.ok(!xml.includes('<script>'));
	assert.match(xml, /&lt;script&gt;&quot;cash &amp; carry&quot;/);
});

test('renders nullish values as empty elements', () => {
	const xml = buildXml('post', { body: 'hi', painting: null, screenshot: undefined });

	assert.match(xml, /<painting\/><screenshot\/>/);
});

test('error documents carry a code', () => {
	assert.match(errorXml(404, 'Not found'), /<code>404<\/code>/);
});

test('dates use the olive format', () => {
	assert.equal(oliveDate(Date.UTC(2026, 0, 2, 3, 4, 5)), '2026-01-02 03:04:05');
});
