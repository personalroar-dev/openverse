import { encodeParamPack } from '../src/auth/param-pack';
import { createServiceToken } from '../src/auth/token';

/**
 * Mints the two headers the Miiverse applet sends, so the portal can be
 * exercised from curl or a desktop browser:
 *   npm run token -- --pid 1000001 --platform wiiu
 */
function argument(name: string, fallback: string): string {
	const index = process.argv.indexOf(`--${name}`);
	return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
}

const pid = Number(argument('pid', '1000001'));
const platform = argument('platform', 'wiiu');
const titleId = argument('title-id', platform === '3ds' ? '000400300000a902' : '000500301001500a');
const hours = Number(argument('hours', '24'));

const token = createServiceToken({
	pid,
	titleId,
	issued: new Date(),
	expires: new Date(Date.now() + hours * 60 * 60 * 1000)
}).toString('base64');

const paramPack = encodeParamPack({
	titleId,
	platformId: platform === '3ds' ? 1 : 0
});

console.log(`X-Nintendo-ServiceToken: ${token}`);
console.log(`X-Nintendo-ParamPack: ${paramPack}`);
