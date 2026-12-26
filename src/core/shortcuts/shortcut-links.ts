import { parseAppLink } from '@/core/app-link';

export type ShortcutItemKind = 'container' | 'project';

export type ShortcutCatalogItem = {
	kind: ShortcutItemKind;
	id: string;
	name: string;
	environmentID: string;
	environmentName: string;
};

export type ShortcutCatalog = {
	schemaVersion: number;
	token: string;
	items: ShortcutCatalogItem[];
};

export const shortcutCatalogSchemaVersion = 1;
export const shortcutCatalogFileName = 'shortcut-catalog.json';

export const containerShortcutActions = ['start', 'stop', 'restart'] as const;
export const projectShortcutActions = ['up', 'redeploy', 'restart', 'down'] as const;
export type ContainerShortcutAction = (typeof containerShortcutActions)[number];
export type ProjectShortcutAction = (typeof projectShortcutActions)[number];

export type ShortcutLink =
	| { type: 'item'; kind: ShortcutItemKind; id: string; environmentID: string; name?: string }
	| {
			type: 'run';
			kind: 'container';
			action: ContainerShortcutAction;
			id: string;
			name: string;
			environmentID: string;
			token: string;
	  }
	| {
			type: 'run';
			kind: 'project';
			action: ProjectShortcutAction;
			id: string;
			name: string;
			environmentID: string;
			token: string;
	  };

function includes<T extends string>(values: readonly T[], value: string | undefined): value is T {
	return value !== undefined && (values as readonly string[]).includes(value);
}

export function parseShortcutLink(path: string): ShortcutLink | undefined {
	const link = parseAppLink(path);
	if (link?.action !== 'item' && link?.action !== 'run') return undefined;
	const param = (key: string) => link.query.get(key)?.trim();
	const kind = param('kind');
	const id = param('id');
	const environmentID = param('env');
	if ((kind !== 'container' && kind !== 'project') || !id || !environmentID) return undefined;
	const name = param('name') || undefined;
	if (link.action === 'item') return { type: 'item', kind, id, environmentID, name };
	const action = param('action');
	const token = param('token') ?? '';
	if (kind === 'container' && includes(containerShortcutActions, action))
		return { type: 'run', kind, action, id, name: name ?? id, environmentID, token };
	if (kind === 'project' && includes(projectShortcutActions, action))
		return { type: 'run', kind, action, id, name: name ?? id, environmentID, token };
	return undefined;
}

export function itemLink(
	item: Pick<ShortcutCatalogItem, 'kind' | 'id' | 'environmentID' | 'name'>
) {
	const query = [
		['kind', item.kind],
		['id', item.id],
		['env', item.environmentID],
		['name', item.name]
	]
		.map(([key, value]) => `${key}=${encodeURIComponent(value ?? '')}`)
		.join('&');
	return `arcane-mobile://item?${query}`;
}

export function itemRoute(
	link: { kind: ShortcutItemKind; id: string; environmentID: string; name?: string },
	group: string
): string {
	const segment = link.kind === 'container' ? 'container' : 'project';
	const query = [`envID=${encodeURIComponent(link.environmentID)}`];
	if (link.name) query.push(`name=${encodeURIComponent(link.name)}`);
	return `/(tabs)/${group}/${segment}/${encodeURIComponent(link.id)}?${query.join('&')}`;
}

export function spotlightItems(items: readonly ShortcutCatalogItem[]) {
	return items.map((item) => ({
		id: itemLink(item),
		title: item.name,
		subtitle: `${item.kind === 'container' ? 'Container' : 'Project'} · ${item.environmentName}`,
		kind: item.kind
	}));
}

export function catalogKey(items: readonly ShortcutCatalogItem[]): string {
	return items
		.map(
			(item) => `${item.kind}:${item.environmentID}:${item.id}:${item.name}:${item.environmentName}`
		)
		.join('|');
}
