/**
 * The applet sends console metadata in X-Nintendo-ParamPack, a base64 encoded
 * backslash delimited key/value list:
 *   \title_id\1407375153889280\platform_id\1\region_id\2\...\
 */
export interface ParamPack {
	titleId: string;
	accessKey: string;
	platformId: number;
	regionId: number;
	languageId: number;
	countryId: number;
	areaId: number;
	networkRestriction: number;
	friendRestriction: number;
	ratingRestriction: number;
	ratingOrganization: number;
	transferableId: string;
	timezoneName: string;
	utcOffset: number;
}

const MAX_ENTRIES = 32;

function numeric(value: string | undefined, fallback: number): number {
	const parsed = Number.parseInt(value ?? '', 10);
	return Number.isFinite(parsed) ? parsed : fallback;
}

export function decodeParamPack(encoded: string): ParamPack | null {
	let decoded: string;
	try {
		decoded = Buffer.from(encoded, 'base64').toString('utf8');
	} catch {
		return null;
	}

	const parts = decoded.split('\\').filter(part => part.length > 0);
	if (parts.length < 2) {
		return null;
	}

	const entries: Record<string, string> = {};
	for (let i = 0; i + 1 < parts.length && i < MAX_ENTRIES * 2; i += 2) {
		entries[parts[i]] = parts[i + 1];
	}

	return {
		titleId: entries.title_id ?? '',
		accessKey: entries.access_key ?? '',
		platformId: numeric(entries.platform_id, 0),
		regionId: numeric(entries.region_id, 2),
		languageId: numeric(entries.language_id, 1),
		countryId: numeric(entries.country_id, 49),
		areaId: numeric(entries.area_id, 0),
		networkRestriction: numeric(entries.network_restriction, 0),
		friendRestriction: numeric(entries.friend_restriction, 0),
		ratingRestriction: numeric(entries.rating_restriction, 20),
		ratingOrganization: numeric(entries.rating_organization, 0),
		transferableId: entries.transferable_id ?? '',
		timezoneName: entries.tz_name ?? 'UTC',
		utcOffset: numeric(entries.utc_offset, 0)
	};
}

export function encodeParamPack(pack: Partial<ParamPack> & { titleId: string }): string {
	const values: Record<string, string | number> = {
		title_id: pack.titleId,
		access_key: pack.accessKey ?? '00000000',
		platform_id: pack.platformId ?? 1,
		region_id: pack.regionId ?? 2,
		language_id: pack.languageId ?? 1,
		country_id: pack.countryId ?? 49,
		area_id: pack.areaId ?? 0,
		network_restriction: pack.networkRestriction ?? 0,
		friend_restriction: pack.friendRestriction ?? 0,
		rating_restriction: pack.ratingRestriction ?? 20,
		rating_organization: pack.ratingOrganization ?? 0,
		transferable_id: pack.transferableId ?? '0',
		tz_name: pack.timezoneName ?? 'UTC',
		utc_offset: pack.utcOffset ?? 0
	};

	const flat = Object.entries(values).map(([key, value]) => `\\${key}\\${value}`).join('');
	return Buffer.from(`${flat}\\`, 'utf8').toString('base64');
}
