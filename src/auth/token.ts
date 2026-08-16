import crypto from 'node:crypto';
import { config } from '../config';

/**
 * Independent service tokens are minted by the account server (the one that
 * answers for account.nintendo.net) and handed to the Miiverse applet, which
 * forwards them to us in the X-Nintendo-ServiceToken header.
 *
 * Layout (28 byte payload + 32 byte HMAC-SHA256 of the payload):
 *   0x00 u32be  pid
 *   0x04 u64be  title id the token was issued for
 *   0x0C u64be  issued at, milliseconds since the epoch
 *   0x14 u64be  expires at, milliseconds since the epoch
 */
const PAYLOAD_SIZE = 28;
const HMAC_SIZE = 32;

export interface ServiceToken {
	pid: number;
	titleId: string;
	issued: Date;
	expires: Date;
}

/** The 3DS uses a base64 alphabet with `.`, `-` and `*` in place of `+`, `/` and `=`. */
export function nintendoBase64Decode(encoded: string): Buffer {
	return Buffer.from(encoded.replaceAll('.', '+').replaceAll('-', '/').replaceAll('*', '='), 'base64');
}

export function nintendoBase64Encode(decoded: Buffer): string {
	return decoded.toString('base64').replaceAll('+', '.').replaceAll('/', '-').replaceAll('=', '*');
}

function sign(payload: Buffer): Buffer {
	return crypto.createHmac('sha256', config.serviceTokenSecret).update(payload).digest();
}

export function createServiceToken(token: ServiceToken): Buffer {
	const payload = Buffer.alloc(PAYLOAD_SIZE);

	payload.writeUInt32BE(token.pid, 0);
	payload.writeBigUInt64BE(BigInt(`0x${token.titleId}`), 4);
	payload.writeBigUInt64BE(BigInt(token.issued.getTime()), 12);
	payload.writeBigUInt64BE(BigInt(token.expires.getTime()), 20);

	return Buffer.concat([payload, sign(payload)]);
}

export function decodeServiceToken(encoded: string): ServiceToken | null {
	let raw: Buffer;
	try {
		raw = nintendoBase64Decode(encoded.trim());
	} catch {
		return null;
	}

	if (raw.length !== PAYLOAD_SIZE + HMAC_SIZE) {
		return null;
	}

	const payload = raw.subarray(0, PAYLOAD_SIZE);
	const mac = raw.subarray(PAYLOAD_SIZE);
	const expected = sign(payload);

	if (!crypto.timingSafeEqual(mac, expected)) {
		return null;
	}

	const token: ServiceToken = {
		pid: payload.readUInt32BE(0),
		titleId: payload.readBigUInt64BE(4).toString(16).padStart(16, '0'),
		issued: new Date(Number(payload.readBigUInt64BE(12))),
		expires: new Date(Number(payload.readBigUInt64BE(20)))
	};

	if (token.expires.getTime() <= Date.now()) {
		return null;
	}

	return token;
}
