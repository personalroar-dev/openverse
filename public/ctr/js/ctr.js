/* ES5 only: the 3DS browser has no let/const, arrow functions or fetch. */
(function () {
	'use strict';

	function post(url, onDone) {
		var xhr = new XMLHttpRequest();
		xhr.open('POST', url, true);
		xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) {
				return;
			}
			var payload = null;
			if (xhr.status >= 200 && xhr.status < 300) {
				try {
					payload = JSON.parse(xhr.responseText);
				} catch (error) {
					payload = null;
				}
			}
			onDone(payload);
		};
		xhr.send();
	}

	window.toggleYeah = function (button) {
		post('/posts/' + button.getAttribute('data-post') + '/empathy', function (data) {
			if (!data) {
				return;
			}
			button.getElementsByTagName('span')[0].innerHTML = data.count;
			button.className = data.empathised ? 'yeah-button on' : 'yeah-button';
		});
	};

	window.toggleCommunityFollow = function (button) {
		post('/titles/' + button.getAttribute('data-community') + '/follow', function (data) {
			if (data) {
				button.innerHTML = data.following ? 'Unfollow' : 'Follow';
			}
		});
	};

	window.toggleUserFollow = function (button) {
		post('/users/' + button.getAttribute('data-user') + '/follow', function (data) {
			if (data) {
				button.innerHTML = data.following ? 'Unfollow' : 'Follow';
			}
		});
	};

	window.revealSpoiler = function (element) {
		element.style.display = 'none';
		var body = element.nextSibling;
		while (body && body.nodeType !== 1) {
			body = body.nextSibling;
		}
		if (body) {
			body.className = 'post-body';
		}
	};
})();
