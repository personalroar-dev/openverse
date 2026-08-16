import { db } from '../db';
import type { UserRow } from './types';

export function getUser(pid: number): UserRow | null {
	const row = db.prepare('SELECT * FROM users WHERE pid = ?').get(pid) as UserRow | undefined;
	return row ?? null;
}

export function getUserByName(username: string): UserRow | null {
	const row = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username) as UserRow | undefined;
	return row ?? null;
}

export interface UpsertUser {
	pid: number;
	username: string;
	screenName?: string;
	countryId?: number;
	languageId?: number;
}

/**
 * Accounts live on the account server, so the first time a console shows up
 * with a valid service token we materialise a local profile for it.
 */
export function ensureUser(input: UpsertUser): UserRow {
	const existing = getUser(input.pid);
	if (existing) {
		return existing;
	}

	db.prepare(`
		INSERT INTO users (pid, username, screen_name, country_id, language_id, created_at)
		VALUES (@pid, @username, @screen_name, @country_id, @language_id, @created_at)
	`).run({
		pid: input.pid,
		username: input.username,
		screen_name: input.screenName ?? input.username,
		country_id: input.countryId ?? 49,
		language_id: input.languageId ?? 1,
		created_at: Date.now()
	});

	const created = getUser(input.pid);
	if (!created) {
		throw new Error(`failed to create user ${input.pid}`);
	}
	return created;
}

export function updateProfile(pid: number, fields: { screenName?: string; bio?: string; miiData?: string; miiFaceUrl?: string }): void {
	const user = getUser(pid);
	if (!user) {
		return;
	}

	db.prepare(`
		UPDATE users SET screen_name = @screen_name, bio = @bio, mii_data = @mii_data, mii_face_url = @mii_face_url
		WHERE pid = @pid
	`).run({
		pid,
		screen_name: fields.screenName ?? user.screen_name,
		bio: fields.bio ?? user.bio,
		mii_data: fields.miiData ?? user.mii_data,
		mii_face_url: fields.miiFaceUrl ?? user.mii_face_url
	});
}

export function followUser(followerPid: number, followeePid: number): void {
	if (followerPid === followeePid) {
		return;
	}
	db.prepare('INSERT OR IGNORE INTO user_follows (follower_pid, followee_pid, created_at) VALUES (?, ?, ?)')
		.run(followerPid, followeePid, Date.now());
}

export function unfollowUser(followerPid: number, followeePid: number): void {
	db.prepare('DELETE FROM user_follows WHERE follower_pid = ? AND followee_pid = ?').run(followerPid, followeePid);
}

export function isFollowingUser(followerPid: number, followeePid: number): boolean {
	const row = db.prepare('SELECT 1 AS hit FROM user_follows WHERE follower_pid = ? AND followee_pid = ?')
		.get(followerPid, followeePid) as { hit: number } | undefined;
	return row !== undefined;
}

export function countFollowing(pid: number): number {
	const row = db.prepare('SELECT COUNT(*) AS total FROM user_follows WHERE follower_pid = ?').get(pid) as { total: number };
	return row.total;
}

export function countFollowers(pid: number): number {
	const row = db.prepare('SELECT COUNT(*) AS total FROM user_follows WHERE followee_pid = ?').get(pid) as { total: number };
	return row.total;
}

export function listFollowing(pid: number): UserRow[] {
	return db.prepare(`
		SELECT users.* FROM user_follows
		JOIN users ON users.pid = user_follows.followee_pid
		WHERE user_follows.follower_pid = ?
		ORDER BY user_follows.created_at DESC
	`).all(pid) as UserRow[];
}
