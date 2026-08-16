import type { XmlNode } from './xml';
import type { CommunityRow, PostWithAuthor } from '../models/types';

/** Served by the portal for accounts that never uploaded a Mii render. */
export const DEFAULT_MII_FACE_URL = '/img/mii-placeholder.png';

/** `2017-11-07 23:59:59`, the format the console expects everywhere. */
export function oliveDate(timestamp: number): string {
	const date = new Date(timestamp);
	const pad = (value: number): string => value.toString().padStart(2, '0');
	return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
		`${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

export function postToXml(post: PostWithAuthor, options: { withMii?: boolean } = {}): XmlNode {
	const node: XmlNode = {
		app_data: post.app_data || undefined,
		body: post.body,
		community_id: post.community_id,
		country_id: post.country_id,
		created_at: oliveDate(post.created_at),
		feeling_id: post.feeling_id,
		id: post.id,
		is_autopost: post.is_autopost ? 1 : 0,
		is_community_private_autopost: 0,
		is_spoiler: post.is_spoiler ? 1 : 0,
		is_app_jumpable: 0,
		empathy_count: post.empathy_count,
		language_id: post.language_id,
		number: 0,
		pid: post.pid,
		platform_id: post.platform_id,
		region_id: post.region_id,
		reply_count: post.reply_count,
		screen_name: post.screen_name,
		title_id: post.title_id
	};

	if (options.withMii) {
		node.mii = post.mii_data || '';
		node.mii_face_url = post.mii_face_url || DEFAULT_MII_FACE_URL;
	}

	if (post.painting) {
		node.painting = {
			format: 'tga',
			content: '',
			size: 0,
			url: post.painting
		};
	}

	if (post.screenshot) {
		node.screenshot = {
			size: 0,
			url: post.screenshot
		};
	}

	if (post.topic_tag) {
		node.topic_tag = {
			name: post.topic_tag,
			title_id: post.title_id
		};
	}

	return node;
}

export function communityToXml(community: CommunityRow): XmlNode {
	return {
		community_id: community.id,
		name: community.name,
		description: community.description,
		icon: community.icon,
		icon_3ds: community.icon,
		pid: community.owner_pid ?? 0,
		app_data: community.app_data,
		is_user_community: community.owner_pid ? '1' : '0'
	};
}
