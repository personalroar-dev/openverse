import { migrate } from '../src/db';
import { createCommunity, followCommunity, listCommunities } from '../src/models/communities';
import { addEmpathy, createPost, listCommunityPosts } from '../src/models/posts';
import { ensureUser, followUser } from '../src/models/users';

/** Fills an empty database with a few communities and posts to browse. */
function seed(): void {
	migrate();

	if (listCommunities(2, 1).length > 0) {
		console.log('Database already seeded, nothing to do.');
		return;
	}

	const admin = ensureUser({ pid: 1000000, username: 'openverse', screenName: 'Openverse' });
	const guest = ensureUser({ pid: 1000001, username: 'kirbyfan', screenName: 'Kirby Fan' });

	const communities = [
		{
			name: 'Openverse Announcements',
			description: 'News about this server.',
			titleIds: '',
			platform: 2
		},
		{
			name: 'Mario Kart 8',
			description: 'Talk about races, tracks and shells.',
			titleIds: '000500001010ec00,000500001010ed00',
			platform: 0
		},
		{
			name: 'Super Smash Bros. for Nintendo 3DS',
			description: 'For everyone still playing on a handheld.',
			titleIds: '0004000000132700',
			platform: 1
		},
		{
			name: 'Drawing',
			description: 'Post your doodles.',
			titleIds: '',
			platform: 2
		}
	].map(community => createCommunity(community));

	communities.forEach(community => followCommunity(community.id, guest.pid));
	followUser(guest.pid, admin.pid);

	createPost({
		communityId: communities[0].id,
		pid: admin.pid,
		body: 'Welcome to Openverse! This server speaks the Miiverse protocol, so your Wii U and 3DS can post here.',
		platformId: 0
	});

	createPost({
		communityId: communities[1].id,
		pid: guest.pid,
		body: 'Rainbow Road still gets me every time.',
		feelingId: 4,
		topicTag: 'Rainbow Road',
		platformId: 0
	});

	createPost({
		communityId: communities[2].id,
		pid: guest.pid,
		body: 'Playing on the original 3DS in 2026 and it holds up.',
		feelingId: 1,
		platformId: 1
	});

	const first = listCommunityPosts(communities[0].id)[0];
	if (first) {
		addEmpathy(first.id, guest.pid);
	}

	console.log(`Seeded ${communities.length} communities.`);
}

seed();
