export type XmlValue = string | number | boolean | null | undefined | XmlNode | XmlValue[];

export interface XmlNode {
	[key: string]: XmlValue;
}

/** Attribute maps are expressed with the reserved `@` key, e.g. { '@': { type: 'list' } }. */
const ATTRIBUTE_KEY = '@';

export function escapeXml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll('\'', '&apos;');
}

function renderValue(name: string, value: XmlValue): string {
	if (value === null || value === undefined) {
		return `<${name}/>`;
	}

	if (Array.isArray(value)) {
		return value.map(item => renderValue(name, item)).join('');
	}

	if (typeof value === 'object') {
		const attributes = value[ATTRIBUTE_KEY];
		let attributeString = '';

		if (attributes && typeof attributes === 'object' && !Array.isArray(attributes)) {
			attributeString = Object.entries(attributes)
				.map(([key, attributeValue]) => ` ${key}="${escapeXml(String(attributeValue))}"`)
				.join('');
		}

		const children = Object.entries(value)
			.filter(([key]) => key !== ATTRIBUTE_KEY)
			.map(([key, child]) => renderValue(key, child))
			.join('');

		return `<${name}${attributeString}>${children}</${name}>`;
	}

	if (typeof value === 'boolean') {
		return `<${name}>${value ? 1 : 0}</${name}>`;
	}

	return `<${name}>${escapeXml(String(value))}</${name}>`;
}

export function buildXml(root: string, body: XmlNode): string {
	return `<?xml version="1.0" encoding="UTF-8"?>\n${renderValue(root, body)}`;
}

export function errorXml(code: number, message: string): string {
	return buildXml('result', {
		has_error: 1,
		version: 1,
		code,
		error_code: code,
		message
	});
}
