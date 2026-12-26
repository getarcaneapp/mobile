export type LabelEntry = { key: string; value: string };

export type LabelValue =
	| { kind: 'text'; text: string }
	| { kind: 'code'; code: string }
	| { kind: 'boolean'; value: boolean }
	| { kind: 'url'; href: string; display: string }
	| { kind: 'datetime'; iso: string }
	| { kind: 'icon'; rawValue: string; previewUrl?: string }
	| { kind: 'hours'; hours: number };

export type LabelField = { label: string; rawKey: string; value: LabelValue };

export type LabelResourceKind = 'router' | 'service' | 'middleware' | 'job';

export type LabelLink = { label: string; href?: string };

export type LabelResource = {
	id: string;
	kind: LabelResourceKind;
	name: string;
	meta: string[];
	codeBlock?: { kind: 'rule' | 'command'; value: string; rawKey: string; links: LabelLink[] };
	fields: LabelField[];
};

export type LabelGroupId = 'traefik' | 'arcane' | 'oci' | 'ofelia' | 'watchtower' | 'compose';

export type LabelGroup = { id: LabelGroupId; fields: LabelField[]; resources: LabelResource[] };

export type ParsedLabels = { groups: LabelGroup[]; other: LabelEntry[] };

export type LabelIconCatalog = 'selfhst' | 'dashboard-icons';

export const LabelGroupInfo: Record<LabelGroupId, { title: string; systemImage: string }> = {
	traefik: { title: 'Traefik', systemImage: 'network' },
	arcane: { title: 'Arcane', systemImage: 'bolt.fill' },
	oci: { title: 'OCI Image Metadata', systemImage: 'square.stack.3d.up' },
	ofelia: { title: 'Ofelia', systemImage: 'clock.arrow.circlepath' },
	watchtower: { title: 'Watchtower', systemImage: 'arrow.triangle.2.circlepath' },
	compose: { title: 'Docker Compose', systemImage: 'shippingbox' }
};

export const LabelResourceKindTitle: Partial<Record<LabelResourceKind, string>> = {
	router: 'Router',
	service: 'Service',
	middleware: 'Middleware'
};

const STRICT_TRUE = new Set(['true']);
const STRICT_FALSE = new Set(['false']);
const LOOSE_TRUE = new Set(['true', '1', 'yes', 'on']);
const LOOSE_FALSE = new Set(['false', '0', 'no', 'off']);
const BOOL_KEYS = new Set([
	'enable',
	'enabled',
	'updater',
	'update-check',
	'oneoff',
	'tls',
	'no-overlap',
	'passhostheader',
	'monitor-only',
	'no-pull',
	'hidden',
	'agent',
	'server',
	'upgrader',
	'recovery',
	'internal.resource',
	'volume-helper',
	'created'
]);
const LIST_KEYS = new Set([
	'depends-on',
	'depends_on',
	'entrypoints',
	'middlewares',
	'config_files',
	'environment_file'
]);
const TEXT_KEYS = new Set(['title', 'description', 'authors', 'vendor']);
const ICON_VARIANTS: Record<string, '' | 'light' | 'dark'> = {
	'com.getarcaneapp.arcane.icon': '',
	'arcane.icon': '',
	'com.getarcaneapp.arcane.icon-light': 'light',
	'arcane.icon-light': 'light',
	'com.getarcaneapp.arcane.icon-dark': 'dark',
	'arcane.icon-dark': 'dark'
};

const ISO_DATETIME_SHAPE = '0000-00-00T00:00:00';
const TRAEFIK_PROTOCOLS = new Set(['http', 'tcp', 'udp']);
const TRAEFIK_HOST_CLAUSE = /\b(Host|HostSNI)\(([^)]+)\)/g;
const TRAEFIK_QUOTED_ARG = /[`'"]([^`'"]+)[`'"]/g;
const HOSTNAME = /^(?:localhost|(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,})$/;
const OFELIA_JOBS = new Set(['job-exec', 'job-run', 'job-local', 'job-service-run']);

type StructuredRule = {
	id: Exclude<LabelGroupId, 'traefik' | 'ofelia'>;
	matches: (lowerKey: string) => boolean;
	prefixes: string[];
};

const STRUCTURED_RULES: StructuredRule[] = [
	{
		id: 'arcane',
		matches: (k) =>
			k.startsWith('com.getarcaneapp.') ||
			k.startsWith('app.getarcane.') ||
			k.startsWith('io.getarcane.') ||
			k === 'com.arcane.created' ||
			Object.hasOwn(ICON_VARIANTS, k),
		prefixes: [
			'com.getarcaneapp.arcane.',
			'com.getarcaneapp.',
			'app.getarcane.',
			'io.getarcane.',
			'arcane.',
			'com.arcane.'
		]
	},
	{
		id: 'oci',
		matches: (k) => k.startsWith('org.opencontainers.'),
		prefixes: ['org.opencontainers.image.', 'org.opencontainers.']
	},
	{
		id: 'watchtower',
		matches: (k) => k.startsWith('com.centurylinklabs.watchtower.'),
		prefixes: ['com.centurylinklabs.watchtower.']
	},
	{
		id: 'compose',
		matches: (k) => k.startsWith('com.docker.compose.'),
		prefixes: ['com.docker.compose.']
	}
];

const KNOWN_FIELD_LABELS: Record<string, string> = {
	title: 'Title',
	description: 'Description',
	version: 'Version',
	revision: 'Revision',
	created: 'Created',
	authors: 'Authors',
	vendor: 'Vendor',
	licenses: 'Licenses',
	source: 'Source',
	url: 'URL',
	documentation: 'Documentation',
	'ref.name': 'Reference Name',
	'base.name': 'Base Image',
	'base.digest': 'Base Digest',
	icon: 'Icon',
	'icon-light': 'Light Icon',
	'icon-dark': 'Dark Icon',
	updater: 'Auto-Update',
	'update-check': 'Update Checks',
	'updater.strategy': 'Update Strategy',
	'updater.constraint': 'Version Constraint',
	'updater.tag-pattern': 'Tag Pattern',
	'updater.delay': 'Update Delay',
	'updater.configured-image': 'Configured Image',
	'depends-on': 'Depends On',
	depends_on: 'Depends On',
	'stop-signal': 'Stop Signal',
	agent: 'Agent',
	hidden: 'Hidden',
	'internal.resource': 'Internal',
	enable: 'Enabled',
	enabled: 'Enabled',
	'docker.network': 'Network',
	entrypoints: 'Entrypoints',
	service: 'Service',
	middlewares: 'Middlewares',
	priority: 'Priority',
	tls: 'TLS',
	'tls.certresolver': 'Cert Resolver',
	'loadbalancer.server.scheme': 'Scheme',
	'loadbalancer.server.url': 'URL',
	'loadbalancer.passhostheader': 'Pass Host Header',
	schedule: 'Schedule',
	command: 'Command',
	container: 'Container',
	image: 'Image',
	user: 'User',
	'no-overlap': 'No Overlap',
	'monitor-only': 'Monitor Only',
	'no-pull': 'No Pull',
	scope: 'Scope',
	project: 'Project',
	'project.working_dir': 'Working Directory',
	'project.config_files': 'Config Files',
	'project.environment_file': 'Environment File',
	'container-number': 'Container Number',
	oneoff: 'One-Off',
	'config-hash': 'Config Hash'
};

function parseBool(raw: string, loose: boolean): boolean | undefined {
	const value = raw.trim().toLowerCase();
	if ((loose ? LOOSE_TRUE : STRICT_TRUE).has(value)) return true;
	if ((loose ? LOOSE_FALSE : STRICT_FALSE).has(value)) return false;
	return undefined;
}

function splitCsv(raw: string): string[] {
	return raw
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
}

const isDigit = (character: string) => character >= '0' && character <= '9';
const isWhitespace = (character: string) => character.trim() === '';

const isWholeNumber = (value: string) => value !== '' && Array.from(value).every(isDigit);

const startsWithDatetime = (value: string) =>
	Array.from(ISO_DATETIME_SHAPE).every((expected, index) => {
		const character = value.charAt(index);
		return expected === '0' ? isDigit(character) : character === expected;
	});

export function safeHttpUrl(raw: string): string | undefined {
	const trimmed = raw.trim();
	const lower = trimmed.toLowerCase();
	const scheme = ['https://', 'http://'].find((candidate) => lower.startsWith(candidate));
	if (scheme === undefined || Array.from(trimmed).some(isWhitespace)) return undefined;
	return ['', '/', '?', '#'].includes(trimmed.charAt(scheme.length)) ? undefined : trimmed;
}

function iconPreviewUrl(
	raw: string,
	variant: '' | 'light' | 'dark',
	catalog: LabelIconCatalog
): string | undefined {
	const trimmed = raw.trim();
	if (!trimmed || trimmed.toLowerCase().startsWith('data:')) return undefined;
	const direct = safeHttpUrl(trimmed);
	if (direct) return direct;
	const slug = encodeURIComponent(trimmed);
	if (catalog === 'dashboard-icons') {
		return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${slug}.svg`;
	}
	return `https://cdn.jsdelivr.net/gh/selfhst/icons@main/svg/${slug}${variant ? `-${variant}` : ''}.svg`;
}

function fieldLabel(suffix: string, rawKey: string): string {
	const known = KNOWN_FIELD_LABELS[suffix.toLowerCase()];
	if (known !== undefined) return known;
	return suffix || rawKey;
}

function formatValue(
	rawKey: string,
	suffix: string,
	rawValue: string,
	catalog: LabelIconCatalog
): LabelValue {
	const lowerKey = rawKey.toLowerCase();
	const lowerSuffix = suffix.toLowerCase();
	const lastSegment = lowerSuffix.split('.').at(-1) ?? lowerSuffix;
	const trimmed = rawValue.trim();

	const iconVariant = ICON_VARIANTS[lowerKey];
	if (iconVariant !== undefined) {
		return { kind: 'icon', rawValue, previewUrl: iconPreviewUrl(rawValue, iconVariant, catalog) };
	}
	if (lowerKey === 'com.getarcaneapp.arcane.updater.delay' && isWholeNumber(trimmed)) {
		return { kind: 'hours', hours: Number.parseInt(trimmed, 10) };
	}

	const bool = parseBool(
		rawValue,
		BOOL_KEYS.has(lowerSuffix) ||
			BOOL_KEYS.has(lastSegment) ||
			lowerKey === 'com.getarcaneapp.arcane'
	);
	if (bool !== undefined) return { kind: 'boolean', value: bool };

	const href = safeHttpUrl(rawValue);
	if (href) return { kind: 'url', href, display: trimmed };

	if (startsWithDatetime(trimmed) && !Number.isNaN(Date.parse(trimmed))) {
		return { kind: 'datetime', iso: trimmed };
	}

	if (LIST_KEYS.has(lastSegment)) {
		const items = splitCsv(rawValue).map((item) => {
			if (lowerKey !== 'com.docker.compose.depends_on') return item;
			const [service, condition] = item.split(':');
			return service && condition ? `${service} (${condition})` : item;
		});
		if (items.length > 0) return { kind: 'code', code: items.join(', ') };
	}

	if (TEXT_KEYS.has(lastSegment)) return { kind: 'text', text: rawValue };

	return { kind: 'code', code: rawValue };
}

function stripPrefix(key: string, prefixes: string[]): string {
	const lower = key.toLowerCase();
	const matched = prefixes.find((prefix) => lower.startsWith(prefix));
	return matched ? key.slice(matched.length) : key;
}

function field(
	entry: LabelEntry,
	suffix: string,
	catalog: LabelIconCatalog,
	label = fieldLabel(suffix, entry.key)
): LabelField {
	return { label, rawKey: entry.key, value: formatValue(entry.key, suffix, entry.value, catalog) };
}

function structuredGroup(
	rule: StructuredRule,
	entries: LabelEntry[],
	catalog: LabelIconCatalog
): LabelGroup {
	return {
		id: rule.id,
		fields: entries.map((entry) => field(entry, stripPrefix(entry.key, rule.prefixes), catalog)),
		resources: []
	};
}

export function traefikHostLinks(rule: string, protocol: string, useHttps: boolean): LabelLink[] {
	const seen = new Set<string>();
	const links: LabelLink[] = [];
	for (const match of rule.matchAll(TRAEFIK_HOST_CLAUSE)) {
		for (const arg of (match[2] ?? '').matchAll(TRAEFIK_QUOTED_ARG)) {
			const host = (arg[1] ?? '').trim();
			if (!host || !HOSTNAME.test(host) || seen.has(host.toLowerCase())) continue;
			seen.add(host.toLowerCase());
			if (protocol === 'http' && match[1] === 'Host') {
				const href = `${useHttps ? 'https' : 'http'}://${host}`;
				links.push({ label: href, href });
			} else {
				links.push({ label: host });
			}
		}
	}
	return links;
}

const TRAEFIK_BUCKETS = ['routers', 'services', 'middlewares'] as const;
type TraefikBucket = (typeof TRAEFIK_BUCKETS)[number];
type PropEntry = { prop: string; entry: LabelEntry };

const TRAEFIK_KIND: Record<TraefikBucket, LabelResourceKind> = {
	routers: 'router',
	services: 'service',
	middlewares: 'middleware'
};

function traefikResource(
	kind: TraefikBucket,
	protocol: string,
	name: string,
	props: PropEntry[],
	catalog: LabelIconCatalog
): LabelResource {
	const meta: string[] = [protocol.toUpperCase()];
	const fields: LabelField[] = [];
	let codeBlock: LabelResource['codeBlock'];
	let tlsEnabled: boolean | undefined;
	let tlsRawKey: string | undefined;
	let certResolver: string | undefined;
	let certResolverRawKey: string | undefined;
	let hasSecureEntrypoint = false;
	const middlewareTypes = new Set<string>();

	for (const { prop, entry } of props) {
		const lowerProp = prop.toLowerCase();
		if (kind === 'routers' && lowerProp === 'rule') {
			codeBlock = { kind: 'rule', value: entry.value, rawKey: entry.key, links: [] };
			continue;
		}
		if (kind === 'routers' && lowerProp === 'tls') {
			const parsed = parseBool(entry.value, true);
			if (parsed !== undefined) {
				tlsEnabled = parsed;
				tlsRawKey = entry.key;
				continue;
			}
		}
		if (kind === 'routers' && lowerProp === 'tls.certresolver') {
			certResolver = entry.value;
			certResolverRawKey = entry.key;
			if (tlsEnabled === undefined) tlsEnabled = true;
			continue;
		}
		if (kind === 'routers' && lowerProp === 'entrypoints') {
			hasSecureEntrypoint = splitCsv(entry.value.toLowerCase()).some(
				(point) => point === 'https' || point.endsWith('secure')
			);
		}
		if (kind === 'services' && lowerProp === 'loadbalancer.server.port') {
			meta.push(`Port ${entry.value}`);
			continue;
		}
		if (kind === 'middlewares') {
			const dot = prop.indexOf('.');
			const type = dot === -1 ? prop : prop.slice(0, dot);
			const nested = dot === -1 ? prop : prop.slice(dot + 1);
			if (type) middlewareTypes.add(type);
			fields.push(field(entry, nested, catalog, nested || type || entry.key));
			continue;
		}
		fields.push(field(entry, prop, catalog));
	}

	if (tlsEnabled === true) {
		meta.push(certResolver ? `TLS (${certResolver})` : 'TLS');
	} else if (tlsEnabled === false) {
		fields.push({
			label: 'TLS',
			rawKey: tlsRawKey ?? '',
			value: { kind: 'boolean', value: false }
		});
		if (certResolver && certResolverRawKey) {
			fields.push({
				label: 'Cert Resolver',
				rawKey: certResolverRawKey,
				value: { kind: 'code', code: certResolver }
			});
		}
	}
	meta.push(...middlewareTypes);
	if (codeBlock) {
		codeBlock.links = traefikHostLinks(
			codeBlock.value,
			protocol,
			tlsEnabled === true || hasSecureEntrypoint
		);
	}
	return {
		id: `${kind}:${protocol}:${name}`,
		kind: TRAEFIK_KIND[kind],
		name,
		meta,
		codeBlock,
		fields
	};
}

function traefikResourceKey(key: string) {
	const [, protocol = '', bucket = '', name, ...rest] = key.split('.');
	const lowerProtocol = protocol.toLowerCase();
	const lowerBucket = bucket.toLowerCase();
	const kind = TRAEFIK_BUCKETS.find((candidate) => candidate === lowerBucket);
	const prop = rest.join('.');
	if (!TRAEFIK_PROTOCOLS.has(lowerProtocol) || !kind || !name) return undefined;
	if (rest.length > 0 && prop === '') return undefined;
	return { protocol: lowerProtocol, kind, name, prop };
}

function traefikGroup(entries: LabelEntry[], catalog: LabelIconCatalog): LabelGroup {
	const fields: LabelField[] = [];
	const buckets: Record<
		TraefikBucket,
		Map<string, { protocol: string; name: string; props: PropEntry[] }>
	> = { routers: new Map(), services: new Map(), middlewares: new Map() };

	for (const entry of entries) {
		const resource = traefikResourceKey(entry.key);
		if (!resource) {
			fields.push(field(entry, entry.key.slice('traefik.'.length), catalog));
			continue;
		}
		const { protocol, kind, name, prop } = resource;
		const id = `${protocol}:${name}`;
		const item = buckets[kind].get(id) ?? { protocol, name, props: [] };
		item.props.push({ prop, entry });
		buckets[kind].set(id, item);
	}

	const build = (kind: TraefikBucket) =>
		Array.from(buckets[kind].values())
			.sort((a, b) => a.protocol.localeCompare(b.protocol) || a.name.localeCompare(b.name))
			.map(({ protocol, name, props }) => traefikResource(kind, protocol, name, props, catalog));

	return {
		id: 'traefik',
		fields,
		resources: [...build('routers'), ...build('services'), ...build('middlewares')]
	};
}

function ofeliaJobKey(key: string) {
	const [, type = '', ...path] = key.split('.');
	const prop = path.pop();
	const name = path.join('.');
	const lowerType = type.toLowerCase();
	if (!OFELIA_JOBS.has(lowerType) || !name || !prop) return undefined;
	return { type: lowerType, name, prop };
}

function ofeliaGroup(entries: LabelEntry[], catalog: LabelIconCatalog): LabelGroup {
	const fields: LabelField[] = [];
	const jobs = new Map<string, { type: string; name: string; props: PropEntry[] }>();

	for (const entry of entries) {
		const parsed = ofeliaJobKey(entry.key);
		if (!parsed) {
			fields.push(field(entry, entry.key.slice('ofelia.'.length), catalog));
			continue;
		}
		const { type, name, prop } = parsed;
		const id = `${type}:${name}`;
		const job = jobs.get(id) ?? { type, name, props: [] };
		job.props.push({ prop, entry });
		jobs.set(id, job);
	}

	const resources = Array.from(jobs.values())
		.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name))
		.map(({ type, name, props }): LabelResource => {
			const meta: string[] = [type];
			const jobFields: LabelField[] = [];
			let codeBlock: LabelResource['codeBlock'];
			for (const { prop, entry } of props) {
				const lowerProp = prop.toLowerCase();
				if (lowerProp === 'command') {
					codeBlock = { kind: 'command', value: entry.value, rawKey: entry.key, links: [] };
				} else if (lowerProp === 'schedule') {
					meta.push(entry.value);
				} else {
					jobFields.push(field(entry, prop, catalog));
				}
			}
			return { id: `${type}:${name}`, kind: 'job', name, meta, codeBlock, fields: jobFields };
		});

	return { id: 'ofelia', fields, resources };
}

function groupFor(lowerKey: string): LabelGroupId | undefined {
	if (lowerKey.startsWith('traefik.')) return 'traefik';
	if (lowerKey.startsWith('ofelia.')) return 'ofelia';
	return STRUCTURED_RULES.find((rule) => rule.matches(lowerKey))?.id;
}

export function parseWellKnownLabels(
	labels: Record<string, string> | undefined,
	catalog: LabelIconCatalog = 'selfhst'
): ParsedLabels {
	const entries = Object.entries(labels ?? {})
		.map(([key, value]) => ({ key, value: String(value ?? '') }))
		.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

	const grouped = new Map<LabelGroupId, LabelEntry[]>();
	const other: LabelEntry[] = [];
	for (const entry of entries) {
		const id = groupFor(entry.key.toLowerCase());
		if (id === undefined) {
			other.push(entry);
			continue;
		}
		const list = grouped.get(id) ?? [];
		list.push(entry);
		grouped.set(id, list);
	}

	const groups: LabelGroup[] = [];
	const traefik = grouped.get('traefik');
	if (traefik) groups.push(traefikGroup(traefik, catalog));
	for (const rule of STRUCTURED_RULES) {
		const list = grouped.get(rule.id);
		if (list) groups.push(structuredGroup(rule, list, catalog));
	}
	const ofelia = grouped.get('ofelia');
	if (ofelia) groups.push(ofeliaGroup(ofelia, catalog));

	return { groups, other };
}

let dateFormatter: Intl.DateTimeFormat | undefined;

function labelDateFormatter() {
	if (!dateFormatter) {
		dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	}
	return dateFormatter;
}

export function labelValueText(value: LabelValue): string {
	switch (value.kind) {
		case 'text':
			return value.text;
		case 'code':
			return value.code;
		case 'boolean':
			return value.value ? 'Yes' : 'No';
		case 'url':
			return value.display;
		case 'icon':
			return value.rawValue;
		case 'hours':
			return `${value.hours}h`;
		case 'datetime': {
			const date = new Date(value.iso);
			if (Number.isNaN(date.getTime())) return value.iso;
			return labelDateFormatter().format(date);
		}
	}
}

export function labelValueIsMonospaced(value: LabelValue): boolean {
	return value.kind === 'code' || value.kind === 'icon' || value.kind === 'hours';
}
