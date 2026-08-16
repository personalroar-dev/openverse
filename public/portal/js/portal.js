/* ES5 only: the Wii U and 3DS browsers have no let/const, arrow functions or fetch. */
(function () {
	'use strict';

	function request(method, url, onDone) {
		var xhr = new XMLHttpRequest();
		xhr.open(method, url, true);
		xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) {
				return;
			}
			if (xhr.status >= 200 && xhr.status < 300) {
				var payload = null;
				try {
					payload = JSON.parse(xhr.responseText);
				} catch (error) {
					payload = null;
				}
				onDone(payload);
			} else {
				onDone(null);
			}
		};
		xhr.send();
	}

	window.toggleYeah = function (button) {
		var id = button.getAttribute('data-post');
		request('POST', '/posts/' + id + '/empathy', function (data) {
			if (!data) {
				return;
			}
			var counter = button.getElementsByTagName('span')[0];
			counter.innerHTML = data.count;
			button.className = data.empathised ? 'yeah-button on' : 'yeah-button';
		});
	};

	window.toggleCommunityFollow = function (button) {
		var id = button.getAttribute('data-community');
		request('POST', '/titles/' + id + '/follow', function (data) {
			if (!data) {
				return;
			}
			button.innerHTML = data.following ? 'Unfollow' : 'Follow';
		});
	};

	window.toggleUserFollow = function (button) {
		var pid = button.getAttribute('data-user');
		request('POST', '/users/' + pid + '/follow', function (data) {
			if (!data) {
				return;
			}
			button.innerHTML = data.following ? 'Unfollow' : 'Follow';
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

	/* Finger/stylus drawing, submitted alongside the post as a base64 PNG. */
	var canvas = document.getElementById('drawing');
	if (canvas && canvas.getContext) {
		var context = canvas.getContext('2d');
		var drawing = false;

		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.strokeStyle = '#333333';
		context.lineWidth = 3;
		context.lineCap = 'round';

		function positionOf(event) {
			var rect = canvas.getBoundingClientRect();
			var source = event.touches && event.touches.length > 0 ? event.touches[0] : event;
			return { x: source.clientX - rect.left, y: source.clientY - rect.top };
		}

		function start(event) {
			drawing = true;
			var point = positionOf(event);
			context.beginPath();
			context.moveTo(point.x, point.y);
			if (event.preventDefault) {
				event.preventDefault();
			}
		}

		function move(event) {
			if (!drawing) {
				return;
			}
			var point = positionOf(event);
			context.lineTo(point.x, point.y);
			context.stroke();
			if (event.preventDefault) {
				event.preventDefault();
			}
		}

		function end() {
			drawing = false;
		}

		canvas.onmousedown = start;
		canvas.onmousemove = move;
		canvas.onmouseup = end;
		canvas.onmouseout = end;
		canvas.ontouchstart = start;
		canvas.ontouchmove = move;
		canvas.ontouchend = end;

		window.clearDrawing = function () {
			context.fillStyle = '#ffffff';
			context.fillRect(0, 0, canvas.width, canvas.height);
			window.hasDrawing = false;
		};

		canvas.onmousedown = (function (original) {
			return function (event) {
				window.hasDrawing = true;
				original(event);
			};
		})(start);

		window.attachDrawing = function () {
			var field = document.getElementById('painting');
			if (!field || !window.hasDrawing) {
				return;
			}
			var data = canvas.toDataURL('image/png');
			field.value = data.substring(data.indexOf(',') + 1);
		};
	} else {
		window.clearDrawing = function () {};
		window.attachDrawing = function () {};
	}
})();
