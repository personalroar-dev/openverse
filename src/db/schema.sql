PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
	pid INTEGER PRIMARY KEY,
	username TEXT NOT NULL UNIQUE,
	screen_name TEXT NOT NULL,
	bio TEXT NOT NULL DEFAULT '',
	mii_data TEXT NOT NULL DEFAULT '',
	mii_face_url TEXT NOT NULL DEFAULT '',
	country_id INTEGER NOT NULL DEFAULT 49,
	language_id INTEGER NOT NULL DEFAULT 1,
	access_level INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS communities (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	parent_id INTEGER REFERENCES communities(id) ON DELETE CASCADE,
	title_ids TEXT NOT NULL DEFAULT '',
	name TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	icon TEXT NOT NULL DEFAULT '',
	app_data TEXT NOT NULL DEFAULT '',
	platform INTEGER NOT NULL DEFAULT 2, -- 0 = wiiu only, 1 = 3ds only, 2 = both
	is_open INTEGER NOT NULL DEFAULT 1,
	owner_pid INTEGER REFERENCES users(pid) ON DELETE SET NULL,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
	id TEXT PRIMARY KEY,
	community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
	parent_post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
	pid INTEGER NOT NULL REFERENCES users(pid) ON DELETE CASCADE,
	body TEXT NOT NULL DEFAULT '',
	painting TEXT,
	screenshot TEXT,
	topic_tag TEXT NOT NULL DEFAULT '',
	app_data TEXT NOT NULL DEFAULT '',
	feeling_id INTEGER NOT NULL DEFAULT 0,
	is_spoiler INTEGER NOT NULL DEFAULT 0,
	is_autopost INTEGER NOT NULL DEFAULT 0,
	search_key TEXT NOT NULL DEFAULT '',
	title_id TEXT NOT NULL DEFAULT '',
	platform_id INTEGER NOT NULL DEFAULT 0, -- 0 = wiiu, 1 = 3ds
	region_id INTEGER NOT NULL DEFAULT 2,
	country_id INTEGER NOT NULL DEFAULT 49,
	language_id INTEGER NOT NULL DEFAULT 1,
	removed INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_posts_community ON posts(community_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_parent ON posts(parent_post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_posts_pid ON posts(pid, created_at DESC);

CREATE TABLE IF NOT EXISTS empathies (
	post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
	pid INTEGER NOT NULL REFERENCES users(pid) ON DELETE CASCADE,
	created_at INTEGER NOT NULL,
	PRIMARY KEY (post_id, pid)
);

CREATE TABLE IF NOT EXISTS community_follows (
	community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
	pid INTEGER NOT NULL REFERENCES users(pid) ON DELETE CASCADE,
	created_at INTEGER NOT NULL,
	PRIMARY KEY (community_id, pid)
);

CREATE TABLE IF NOT EXISTS user_follows (
	follower_pid INTEGER NOT NULL REFERENCES users(pid) ON DELETE CASCADE,
	followee_pid INTEGER NOT NULL REFERENCES users(pid) ON DELETE CASCADE,
	created_at INTEGER NOT NULL,
	PRIMARY KEY (follower_pid, followee_pid)
);
