import type { Event } from '@/sdk/models/event/Event';
import { Permission } from '@/sdk/models/role/Permission';

export type EventResourceKind = 'container' | 'project' | 'image' | 'volume' | 'network';

export type EventResourceLink = {
	kind: EventResourceKind;
	title: string;
	systemImage: string;
	path: string;
	params: Record<string, string | undefined>;
	permission: string;
	environmentID: string;
};

const kinds: Record<
	EventResourceKind,
	{ title: string; systemImage: string; segment: string; permission: string }
> = {
	container: {
		title: 'Open Container',
		systemImage: 'shippingbox',
		segment: 'container',
		permission: Permission.Containers.read
	},
	project: {
		title: 'Open Project',
		systemImage: 'square.stack.3d.up',
		segment: 'project',
		permission: Permission.Projects.read
	},
	image: {
		title: 'Open Image',
		systemImage: 'photo',
		segment: 'image',
		permission: Permission.Images.read
	},
	volume: {
		title: 'Open Volume',
		systemImage: 'externaldrive',
		segment: 'volume',
		permission: Permission.Volumes.read
	},
	network: {
		title: 'Open Network',
		systemImage: 'network',
		segment: 'network',
		permission: Permission.Networks.read
	}
};

function isKind(value: string): value is EventResourceKind {
	return Object.hasOwn(kinds, value);
}

export function eventResourceLink(
	event: Pick<Event, 'type' | 'resourceType' | 'resourceId' | 'resourceName' | 'environmentId'>
): EventResourceLink | undefined {
	const kind = event.resourceType?.toLowerCase();
	const id = event.resourceId?.trim();
	const environmentID = event.environmentId;
	if (!kind || !isKind(kind) || !id || !environmentID) return undefined;
	if (event.type.toLowerCase().endsWith('.delete')) return undefined;
	if (kind === 'image' && !id.startsWith('sha256:')) return undefined;
	const meta = kinds[kind];
	return {
		kind,
		title: meta.title,
		systemImage: meta.systemImage,
		path: `${meta.segment}/${encodeURIComponent(id)}`,
		params: {
			envID: environmentID,
			name: kind === 'project' ? (event.resourceName ?? undefined) : undefined
		},
		permission: meta.permission,
		environmentID
	};
}
