import crypto from 'node:crypto';
import { db } from '../db';
import type { PostRow, PostWithAuthor } from './types';

const POST_SELECT = `
	SELECT posts.*,
		users.screen_name AS screen_name,
		users.mii_data AS mii_data,
		users.mii_face_url AS mii_face_url,
		communities.name AS community_name,
		(SELECT COUNT(*) FROM empathies WHERE empathies.post_id = posts.id) AS empathy_count,
		(SELECT COUNT(*) FROM posts AS replies WHERE replies.parent_post_id = posts.id AND replies.removed = 0) AS reply_count
	FROM posts
	JOIN users ON users.pid = posts.pid
	JOIN communities ON communities.id = posts.community_id
`;

export interface CreatePost {
	communityId: number;
	pid: number;
	body?: string;
	painting?: string | null;
	screenshot?: string | null;
	topicTag?: string;
	appData?: string;
	feelingId?: number;
	isSpoiler?: boolean;
	isAutopost?: boolean;
	searchKey?: string;
	titleId?: string;
	platformId?: number;
	regionId?: number;
	countryId?: number;
	languageId?: number;
	parentPostId?: string | null;
}

/** Miiverse post ids are opaque short strings such as `AYMHCAABAAAsUZTz9SFA`. */
function generatePostId(): string {
	return crypto.randomBytes(15).toString('base64url').slice(0, 20);
}

export function createPost(input: CreatePost): PostWithAuthor {
	const id = generatePostId();

	db.prepare(`
		INSERT INTO posts (
			id, community_id, parent_post_id, pid, body, painting, screenshot, topic_tag, app_data,
			feeling_id, is_spoiler, is_autopost, search_key, title_id, platform_id, region_id,
			country_id, language_id, created_at
		) VALUES (
			@id, @community_id, @parent_post_id, @pid, @body, @painting, @screenshot, @topic_tag, @app_data,
			@feeling_id, @is_spoiler, @is_autopost, @search_key, @title_id, @platform_id, @region_id,
			@country_id, @language_id, @created_at
		)
	`).run({
		id,
		community_id: input.communityId,
		parent_post_id: input.parentPostId ?? null,
		pid: input.pid,
		body: input.body ?? '',
		painting: input.painting ?? null,
		screenshot: input.screenshot ?? null,
		topic_tag: input.topicTag ?? '',
		app_data: input.appData ?? '',
		feeling_id: input.feelingId ?? 0,
		is_spoiler: input.isSpoiler ? 1 : 0,
		is_autopost: input.isAutopost ? 1 : 0,
		search_key: input.searchKey ?? '',
		title_id: input.titleId ?? '',
		platform_id: input.platformId ?? 0,
		region_id: input.regionId ?? 2,
		country_id: input.countryId ?? 49,
		language_id: input.languageId ?? 1,
		created_at: Date.now()
	});

	const created = getPost(id);
	if (!created) {
		throw new Error('failed to create post');
	}
	return created;
}

export function getPost(id: string): PostWithAuthor | null {
	const row = db.prepare(`${POST_SELECT} WHERE posts.id = ?`).get(id) as PostWithAuthor | undefined;
	return row ?? null;
}

export function listCommunityPosts(communityId: number, limit = 30, offset = 0): PostWithAuthor[] {
	return db.prepare(`
		${POST_SELECT}
		WHERE posts.community_id = @community_id AND posts.parent_post_id IS NULL AND posts.removed = 0
		ORDER BY posts.created_at DESC LIMIT @limit OFFSET @offset
	`).all({ community_id: communityId, limit, offset }) as PostWithAuthor[];
}

export function listPopularCommunityPosts(communityId: number, limit = 30): PostWithAuthor[] {
	return db.prepare(`
		${POST_SELECT}
		WHERE posts.community_id = @community_id AND posts.parent_post_id IS NULL AND posts.removed = 0
		ORDER BY empathy_count DESC, posts.created_at DESC LIMIT @limit
	`).all({ community_id: communityId, limit }) as PostWithAuthor[];
}

export function listReplies(postId: string, limit = 50): PostWithAuthor[] {
	return db.prepare(`
		${POST_SELECT}
		WHERE posts.parent_post_id = @post_id AND posts.removed = 0
		ORDER BY posts.created_at ASC LIMIT @limit
	`).all({ post_id: postId, limit }) as PostWithAuthor[];
}

export function listUserPosts(pid: number, limit = 30, offset = 0): PostWithAuthor[] {
	return db.prepare(`
		${POST_SELECT}
		WHERE posts.pid = @pid AND posts.parent_post_id IS NULL AND posts.removed = 0
		ORDER BY posts.created_at DESC LIMIT @limit OFFSET @offset
	`).all({ pid, limit, offset }) as PostWithAuthor[];
}

/** Activity feed: posts from the people and communities the user follows. */
export function listActivityFeed(pid: number, limit = 30, offset = 0): PostWithAuthor[] {
	return db.prepare(`
		${POST_SELECT}
		WHERE posts.parent_post_id IS NULL AND posts.removed = 0 AND (
			posts.pid IN (SELECT followee_pid FROM user_follows WHERE follower_pid = @pid)
			OR posts.community_id IN (SELECT community_id FROM community_follows WHERE pid = @pid)
		)
		ORDER BY posts.created_at DESC LIMIT @limit OFFSET @offset
	`).all({ pid, limit, offset }) as PostWithAuthor[];
}

export function listRecentPosts(limit = 30, offset = 0): PostWithAuthor[] {
	return db.prepare(`
		${POST_SELECT}
		WHERE posts.parent_post_id IS NULL AND posts.removed = 0
		ORDER BY posts.created_at DESC LIMIT @limit OFFSET @offset
	`).all({ limit, offset }) as PostWithAuthor[];
}

export function removePost(id: string, pid: number): boolean {
	const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as PostRow | undefined;
	if (!post || post.pid !== pid) {
		return false;
	}
	db.prepare('UPDATE posts SET removed = 1 WHERE id = ?').run(id);
	return true;
}

export function addEmpathy(postId: string, pid: number): number {
	db.prepare('INSERT OR IGNORE INTO empathies (post_id, pid, created_at) VALUES (?, ?, ?)').run(postId, pid, Date.now());
	return countEmpathies(postId);
}

export function removeEmpathy(postId: string, pid: number): number {
	db.prepare('DELETE FROM empathies WHERE post_id = ? AND pid = ?').run(postId, pid);
	return countEmpathies(postId);
}

export function countEmpathies(postId: string): number {
	const row = db.prepare('SELECT COUNT(*) AS total FROM empathies WHERE post_id = ?').get(postId) as { total: number };
	return row.total;
}

export function hasEmpathy(postId: string, pid: number): boolean {
	const row = db.prepare('SELECT 1 AS hit FROM empathies WHERE post_id = ? AND pid = ?').get(postId, pid) as { hit: number } | undefined;
	return row !== undefined;
}

export function countUserPosts(pid: number): number {
	const row = db.prepare('SELECT COUNT(*) AS total FROM posts WHERE pid = ? AND removed = 0').get(pid) as { total: number };
	return row.total;
}

export function countUserEmpathiesReceived(pid: number): number {
	const row = db.prepare(`
		SELECT COUNT(*) AS total FROM empathies
		JOIN posts ON posts.id = empathies.post_id
		WHERE posts.pid = ?
	`).get(pid) as { total: number };
	return row.total;
}
