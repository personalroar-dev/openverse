import express from 'express';
import multer from 'multer';
import { buildXml, errorXml } from '../../lib/xml';
import { communityToXml, oliveDate, postToXml } from '../../lib/olive';
import { getCommunity, getCommunityByTitleId, listCommunities, listFollowedCommunities } from '../../models/communities';
import {
	addEmpathy,
	createPost,
	getPost,
	listCommunityPosts,
	listPopularCommunityPosts,
	listRecentPosts,
	listReplies
} from '../../models/posts';
import { listFollowing } from '../../models/users';
import { saveImage } from '../../lib/images';
import type { PostWithAuthor } from '../../models/types';

export const apiRouter = express.Router();

const upload = multer({ limits: { fileSize: 3 * 1024 * 1024 } });

function requireUser(request: express.Request, response: express.Response): boolean {
	if (!request.user) {
		response.status(401).type('application/xml').send(errorXml(16, 'BAD_TOKEN'));
		return false;
	}
	return true;
}

function parseLimit(value: unknown, fallback: number): number {
	const limit = Number.parseInt(String(value ?? ''), 10);
	if (!Number.isFinite(limit) || limit <= 0) {
		return fallback;
	}
	return Math.min(limit, 100);
}

function postsResult(posts: PostWithAuthor[], withMii: boolean, communityId?: number): string {
	return buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'posts',
		expire: oliveDate(Date.now() + 24 * 60 * 60 * 1000),
		topic: communityId === undefined ? undefined : { community_id: communityId },
		posts: posts.map(post => ({ post: postToXml(post, { withMii }) }))
	});
}

apiRouter.get('/v1/communities', (request, response) => {
	response.type('application/xml');

	const communities = request.query.type === 'following' && request.user
		? listFollowedCommunities(request.user.pid)
		: listCommunities(request.platformId, parseLimit(request.query.limit, 50));

	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'communities',
		communities: communities.map(community => ({ community: communityToXml(community) }))
	}));
});

apiRouter.get('/v1/communities/:communityId/posts', (request, response) => {
	response.type('application/xml');

	const communityId = Number(request.params.communityId);
	const withMii = request.query.with_mii === '1';
	const limit = parseLimit(request.query.limit, 30);

	// * Community 0 is the "all activity" pseudo community the applet uses.
	if (communityId === 0) {
		response.send(postsResult(listRecentPosts(limit), withMii, 0));
		return;
	}

	const community = getCommunity(communityId);
	if (!community) {
		response.status(404).send(errorXml(919, 'COMMUNITY_NOT_FOUND'));
		return;
	}

	const posts = request.query.is_hot === '1'
		? listPopularCommunityPosts(communityId, limit)
		: listCommunityPosts(communityId, limit);

	response.send(postsResult(posts, withMii, communityId));
});

apiRouter.get('/v1/posts/:postId', (request, response) => {
	response.type('application/xml');

	const post = getPost(request.params.postId);
	if (!post || post.removed) {
		response.status(404).send(errorXml(918, 'POST_NOT_FOUND'));
		return;
	}

	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'post',
		post: postToXml(post, { withMii: request.query.with_mii === '1' })
	}));
});

apiRouter.get('/v1/posts/:postId/replies', (request, response) => {
	response.type('application/xml');

	const post = getPost(request.params.postId);
	if (!post) {
		response.status(404).send(errorXml(918, 'POST_NOT_FOUND'));
		return;
	}

	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'replies',
		posts: listReplies(post.id).map(reply => ({ post: postToXml(reply, { withMii: request.query.with_mii === '1' }) }))
	}));
});

apiRouter.post('/v1/posts/:postId/empathies', (request, response) => {
	response.type('application/xml');
	if (!requireUser(request, response) || !request.user) {
		return;
	}

	const post = getPost(request.params.postId);
	if (!post) {
		response.status(404).send(errorXml(918, 'POST_NOT_FOUND'));
		return;
	}

	const count = addEmpathy(post.id, request.user.pid);
	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'empathy',
		empathy_count: count
	}));
});

/** Games post through here with the title id from the ParamPack. */
apiRouter.post('/v1/posts', upload.any(), (request, response) => {
	response.type('application/xml');
	if (!requireUser(request, response) || !request.user) {
		return;
	}

	const body = request.body as Record<string, string | undefined>;
	const titleId = request.paramPack?.titleId ?? body.title_id ?? '';
	const community = body.community_id
		? getCommunity(Number(body.community_id))
		: getCommunityByTitleId(titleId);

	if (!community) {
		response.status(404).send(errorXml(919, 'COMMUNITY_NOT_FOUND'));
		return;
	}

	const files = Array.isArray(request.files) ? request.files : [];
	const screenshotFile = files.find(file => file.fieldname === 'screenshot');

	const painting = body.painting ? saveImage(Buffer.from(body.painting.replace(/\0/g, '').trim(), 'base64'), 'painting.bmp') : null;
	const screenshot = screenshotFile ? saveImage(screenshotFile.buffer, 'screenshot.jpg') : null;

	if (!body.body && !painting && !screenshot) {
		response.status(400).send(errorXml(921, 'EMPTY_POST'));
		return;
	}

	const post = createPost({
		communityId: community.id,
		pid: request.user.pid,
		body: body.body ?? '',
		painting,
		screenshot,
		appData: body.app_data ?? '',
		feelingId: Number(body.feeling_id ?? 0) || 0,
		isSpoiler: body.spoiler === '1',
		isAutopost: body.is_autopost === '1',
		searchKey: body.search_key ?? '',
		topicTag: body.topic_tag ?? '',
		titleId,
		platformId: request.platformId,
		regionId: request.paramPack?.regionId,
		countryId: request.paramPack?.countryId ?? request.user.country_id,
		languageId: request.paramPack?.languageId ?? request.user.language_id
	});

	response.status(200).send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'post',
		post: postToXml(post, { withMii: true })
	}));
});

apiRouter.get('/v1/people', (request, response) => {
	response.type('application/xml');

	const withMii = request.query.with_mii === '1';
	const limit = parseLimit(request.query.limit, 10);

	let posts: PostWithAuthor[] = listRecentPosts(limit);
	if (request.query.relation === 'following' && request.user) {
		const following = listFollowing(request.user.pid).map(user => user.pid);
		posts = posts.filter(post => following.includes(post.pid));
	}

	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'posts',
		expire: oliveDate(Date.now() + 24 * 60 * 60 * 1000),
		people: posts.map(post => ({
			person: {
				posts: [{ post: postToXml(post, { withMii }) }]
			}
		}))
	}));
});

apiRouter.get('/v1/status', (request, response) => {
	response.type('application/xml');
	response.send(buildXml('result', {
		has_error: 0,
		version: 1,
		request_name: 'status',
		status: 'ok'
	}));
});
