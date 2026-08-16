export interface UserRow {
	pid: number;
	username: string;
	screen_name: string;
	bio: string;
	mii_data: string;
	mii_face_url: string;
	country_id: number;
	language_id: number;
	access_level: number;
	created_at: number;
}

export interface CommunityRow {
	id: number;
	parent_id: number | null;
	title_ids: string;
	name: string;
	description: string;
	icon: string;
	app_data: string;
	platform: number;
	is_open: number;
	owner_pid: number | null;
	created_at: number;
}

export interface PostRow {
	id: string;
	community_id: number;
	parent_post_id: string | null;
	pid: number;
	body: string;
	painting: string | null;
	screenshot: string | null;
	topic_tag: string;
	app_data: string;
	feeling_id: number;
	is_spoiler: number;
	is_autopost: number;
	search_key: string;
	title_id: string;
	platform_id: number;
	region_id: number;
	country_id: number;
	language_id: number;
	removed: number;
	created_at: number;
}

export interface PostWithAuthor extends PostRow {
	screen_name: string;
	mii_data: string;
	mii_face_url: string;
	empathy_count: number;
	reply_count: number;
	community_name: string;
}
