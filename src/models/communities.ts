import { db } from '../db';
import type { CommunityRow } from './types';

export function getCommunity(id: number): CommunityRow | null {
	const row = db.prepare('SELECT * FROM communities WHERE id = ?').get(id) as CommunityRow | undefined;
	return row ?? null;
}

/** Games post through the XML API using their title id, not a community id. */
export function getCommunityByTitleId(titleId: string): CommunityRow | null {
	const normalized = titleId.toLowerCase();
	const rows = db.prepare('SELECT * FROM communities WHERE title_ids != \'\'').all() as CommunityRow[];
	return rows.find(row => row.title_ids.toLowerCase().split(',').map(id => id.trim()).includes(normalized)) ?? null;
}

export function listCommunities(platformId: number, limit = 50, offset = 0): CommunityRow[] {
	return db.prepare(`
		SELECT * FROM communities
		WHERE parent_id IS NULL AND (platform = 2 OR platform = @platform)
		ORDER BY name ASC
		LIMIT @limit OFFSET @offset
	`).all({ platform: platformId, limit, offset }) as CommunityRow[];
}

export function listSubCommunities(parentId: number): CommunityRow[] {
	return db.prepare('SELECT * FROM communities WHERE parent_id = ? ORDER BY created_at DESC').all(parentId) as CommunityRow[];
}

export function listFollowedCommunities(pid: number): CommunityRow[] {
	return db.prepare(`
		SELECT communities.* FROM community_follows
		JOIN communities ON communities.id = community_follows.community_id
		WHERE community_follows.pid = ?
		ORDER BY community_follows.created_at DESC
	`).all(pid) as CommunityRow[];
}

export interface CreateCommunity {
	name: string;
	description?: string;
	icon?: string;
	titleIds?: string;
	platform?: number;
	parentId?: number | null;
	ownerPid?: number | null;
	appData?: string;
}

export function createCommunity(input: CreateCommunity): CommunityRow {
	const result = db.prepare(`
		INSERT INTO communities (parent_id, title_ids, name, description, icon, app_data, platform, owner_pid, created_at)
		VALUES (@parent_id, @title_ids, @name, @description, @icon, @app_data, @platform, @owner_pid, @created_at)
	`).run({
		parent_id: input.parentId ?? null,
		title_ids: input.titleIds ?? '',
		name: input.name,
		description: input.description ?? '',
		icon: input.icon ?? '',
		app_data: input.appData ?? '',
		platform: input.platform ?? 2,
		owner_pid: input.ownerPid ?? null,
		created_at: Date.now()
	});

	const created = getCommunity(Number(result.lastInsertRowid));
	if (!created) {
		throw new Error('failed to create community');
	}
	return created;
}

export function followCommunity(communityId: number, pid: number): void {
	db.prepare('INSERT OR IGNORE INTO community_follows (community_id, pid, created_at) VALUES (?, ?, ?)')
		.run(communityId, pid, Date.now());
}

export function unfollowCommunity(communityId: number, pid: number): void {
	db.prepare('DELETE FROM community_follows WHERE community_id = ? AND pid = ?').run(communityId, pid);
}

export function isFollowingCommunity(communityId: number, pid: number): boolean {
	const row = db.prepare('SELECT 1 AS hit FROM community_follows WHERE community_id = ? AND pid = ?')
		.get(communityId, pid) as { hit: number } | undefined;
	return row !== undefined;
}

export function countCommunityFollowers(communityId: number): number {
	const row = db.prepare('SELECT COUNT(*) AS total FROM community_follows WHERE community_id = ?')
		.get(communityId) as { total: number };
	return row.total;
}
