import express from 'express';
import multer from 'multer';
import { config } from '../../config';
import { saveImage } from '../../lib/images';
import {
	countCommunityFollowers,
	createCommunity,
	followCommunity,
	getCommunity,
	isFollowingCommunity,
	listCommunities,
	listFollowedCommunities,
	listSubCommunities,
	unfollowCommunity
} from '../../models/communities';
import {
	addEmpathy,
	countUserEmpathiesReceived,
	countUserPosts,
	createPost,
	getPost,
	hasEmpathy,
	listActivityFeed,
	listCommunityPosts,
	listPopularCommunityPosts,
	listRecentPosts,
	listReplies,
	listUserPosts,
	removeEmpathy,
	removePost
} from '../../models/posts';
import {
	countFollowers,
	countFollowing,
	followUser,
	getUser,
	isFollowingUser,
	listFollowing,
	unfollowUser,
	updateProfile
} from '../../models/users';

export type WebFlavour = 'portal' | 'ctr';

const upload = multer({ limits: { fileSize: 3 * 1024 * 1024 } });

/**
 * The Wii U portal and the 3DS applet browse the same data with the same
 * routes; only the rendered markup differs, so both share this router and pick
 * their own view directory.
 */
export function createWebRouter(flavour: WebFlavour): express.Router {
	const router = express.Router();

	function view(name: string): string {
		return `${flavour}/${name}`;
	}

	router.use((request, response, next) => {
		response.locals.flavour = flavour;
		response.locals.user = request.user;
		response.locals.currentPath = request.path;
		next();
	});

	function requireUser(request: express.Request, response: express.Response): boolean {
		if (request.user) {
			return true;
		}
		response.status(403).render(view('error'), {
			code: 5989999,
			message: 'Unable to read your service token. Open Miiverse from a linked account, or enable guest browsing.'
		});
		return false;
	}

	router.get('/', (request, response) => {
		if (!request.user) {
			response.render(view('feed'), {
				title: 'Openverse',
				posts: listRecentPosts(20),
				guest: true
			});
			return;
		}

		const posts = listActivityFeed(request.user.pid, 20);
		response.render(view('feed'), {
			title: 'Activity Feed',
			posts: posts.length > 0 ? posts : listRecentPosts(20),
			guest: false,
			isFallbackFeed: posts.length === 0
		});
	});

	router.get('/communities', (request, response) => {
		response.render(view('communities'), {
			title: 'Communities',
			communities: listCommunities(request.platformId, 100),
			followed: request.user ? listFollowedCommunities(request.user.pid) : []
		});
	});

	router.get('/titles/:communityId', (request, response) => {
		const community = getCommunity(Number(request.params.communityId));
		if (!community) {
			response.status(404).render(view('error'), { code: 919, message: 'That community does not exist.' });
			return;
		}

		const hot = request.query.sort === 'hot';
		response.render(view('community'), {
			title: community.name,
			community,
			subCommunities: listSubCommunities(community.id),
			posts: hot ? listPopularCommunityPosts(community.id, 30) : listCommunityPosts(community.id, 30),
			hot,
			followerCount: countCommunityFollowers(community.id),
			following: request.user ? isFollowingCommunity(community.id, request.user.pid) : false
		});
	});

	router.post('/titles/:communityId/follow', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const community = getCommunity(Number(request.params.communityId));
		if (!community) {
			response.status(404).json({ error: 'not found' });
			return;
		}

		const following = isFollowingCommunity(community.id, request.user.pid);
		if (following) {
			unfollowCommunity(community.id, request.user.pid);
		} else {
			followCommunity(community.id, request.user.pid);
		}

		response.json({ following: !following, followers: countCommunityFollowers(community.id) });
	});

	router.get('/titles/:communityId/new', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const community = getCommunity(Number(request.params.communityId));
		if (!community) {
			response.status(404).render(view('error'), { code: 919, message: 'That community does not exist.' });
			return;
		}

		response.render(view('compose'), {
			title: `Post to ${community.name}`,
			community,
			replyTo: null
		});
	});

	router.post('/titles/:communityId/posts', upload.any(), (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const community = getCommunity(Number(request.params.communityId));
		if (!community) {
			response.status(404).render(view('error'), { code: 919, message: 'That community does not exist.' });
			return;
		}

		const body = request.body as Record<string, string | undefined>;
		const painting = body.painting
			? saveImage(Buffer.from(body.painting.replace(/\0/g, '').trim(), 'base64'), 'painting.bmp')
			: null;

		const text = (body.body ?? '').trim();
		if (!text && !painting) {
			response.status(400).render(view('compose'), {
				title: `Post to ${community.name}`,
				community,
				replyTo: null,
				error: 'Write something or draw something first.'
			});
			return;
		}

		const post = createPost({
			communityId: community.id,
			pid: request.user.pid,
			body: text.slice(0, 2000),
			painting,
			feelingId: Number(body.feeling_id ?? 0) || 0,
			isSpoiler: body.spoiler === '1',
			topicTag: (body.topic_tag ?? '').slice(0, 60),
			titleId: request.paramPack?.titleId ?? '',
			platformId: request.platformId,
			regionId: request.paramPack?.regionId,
			countryId: request.paramPack?.countryId ?? request.user.country_id,
			languageId: request.paramPack?.languageId ?? request.user.language_id
		});

		response.redirect(`/posts/${post.id}`);
	});

	router.get('/posts/:postId', (request, response) => {
		const post = getPost(request.params.postId);
		if (!post || post.removed) {
			response.status(404).render(view('error'), { code: 918, message: 'That post is gone.' });
			return;
		}

		response.render(view('post'), {
			title: `Post by ${post.screen_name}`,
			post,
			replies: listReplies(post.id),
			empathised: request.user ? hasEmpathy(post.id, request.user.pid) : false
		});
	});

	router.post('/posts/:postId/empathy', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const post = getPost(request.params.postId);
		if (!post) {
			response.status(404).json({ error: 'not found' });
			return;
		}

		const had = hasEmpathy(post.id, request.user.pid);
		const count = had ? removeEmpathy(post.id, request.user.pid) : addEmpathy(post.id, request.user.pid);
		response.json({ empathised: !had, count });
	});

	router.post('/posts/:postId/replies', upload.any(), (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const parent = getPost(request.params.postId);
		if (!parent) {
			response.status(404).render(view('error'), { code: 918, message: 'That post is gone.' });
			return;
		}

		const body = request.body as Record<string, string | undefined>;
		const painting = body.painting
			? saveImage(Buffer.from(body.painting.replace(/\0/g, '').trim(), 'base64'), 'painting.bmp')
			: null;
		const text = (body.body ?? '').trim();

		if (text || painting) {
			createPost({
				communityId: parent.community_id,
				parentPostId: parent.id,
				pid: request.user.pid,
				body: text.slice(0, 2000),
				painting,
				feelingId: Number(body.feeling_id ?? 0) || 0,
				titleId: request.paramPack?.titleId ?? '',
				platformId: request.platformId,
				countryId: request.paramPack?.countryId ?? request.user.country_id,
				languageId: request.paramPack?.languageId ?? request.user.language_id
			});
		}

		response.redirect(`/posts/${parent.id}`);
	});

	router.post('/posts/:postId/delete', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const post = getPost(request.params.postId);
		if (!post) {
			response.status(404).json({ error: 'not found' });
			return;
		}

		const removed = removePost(post.id, request.user.pid);
		response.json({ removed });
	});

	router.get('/users/me', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}
		response.redirect(`/users/${request.user.pid}`);
	});

	router.get('/users/:pid', (request, response) => {
		const profile = getUser(Number(request.params.pid));
		if (!profile) {
			response.status(404).render(view('error'), { code: 920, message: 'That user does not exist.' });
			return;
		}

		response.render(view('profile'), {
			title: profile.screen_name,
			profile,
			posts: listUserPosts(profile.pid, 20),
			stats: {
				posts: countUserPosts(profile.pid),
				empathies: countUserEmpathiesReceived(profile.pid),
				following: countFollowing(profile.pid),
				followers: countFollowers(profile.pid)
			},
			following: request.user ? isFollowingUser(request.user.pid, profile.pid) : false,
			isSelf: request.user?.pid === profile.pid
		});
	});

	router.post('/users/:pid/follow', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const profile = getUser(Number(request.params.pid));
		if (!profile) {
			response.status(404).json({ error: 'not found' });
			return;
		}

		const following = isFollowingUser(request.user.pid, profile.pid);
		if (following) {
			unfollowUser(request.user.pid, profile.pid);
		} else {
			followUser(request.user.pid, profile.pid);
		}

		response.json({ following: !following, followers: countFollowers(profile.pid) });
	});

	router.get('/settings', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		response.render(view('settings'), {
			title: 'Profile Settings',
			profile: request.user,
			following: listFollowing(request.user.pid)
		});
	});

	router.post('/settings', upload.any(), (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const body = request.body as Record<string, string | undefined>;
		updateProfile(request.user.pid, {
			screenName: (body.screen_name ?? '').trim().slice(0, 32) || request.user.screen_name,
			bio: (body.bio ?? '').trim().slice(0, 480)
		});

		response.redirect('/settings');
	});

	router.get('/communities/new', (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}
		response.render(view('newCommunity'), { title: 'Create a community' });
	});

	router.post('/communities', upload.any(), (request, response) => {
		if (!requireUser(request, response) || !request.user) {
			return;
		}

		const body = request.body as Record<string, string | undefined>;
		const name = (body.name ?? '').trim();
		if (!name) {
			response.status(400).render(view('newCommunity'), { title: 'Create a community', error: 'A name is required.' });
			return;
		}

		const community = createCommunity({
			name: name.slice(0, 60),
			description: (body.description ?? '').trim().slice(0, 480),
			platform: 2,
			ownerPid: request.user.pid,
			parentId: body.parent_id ? Number(body.parent_id) : null
		});

		followCommunity(community.id, request.user.pid);
		response.redirect(`/titles/${community.id}`);
	});

	/** Polled by the applet header for the notification badge. */
	router.get('/users/notifications.json', (request, response) => {
		response.json({ notification_count: 0 });
	});

	router.get('/about', (request, response) => {
		response.render(view('about'), {
			title: 'About Openverse',
			hosts: config.hosts
		});
	});

	return router;
}
