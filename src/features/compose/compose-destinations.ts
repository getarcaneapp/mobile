import type { ComposeBindingRef } from './compose-session';
import type { ComposeEntryKind } from './model/compose-entry-draft';
import type { ComposeFieldPathComponent } from './model/compose-native-field';

type Base = { binding: ComposeBindingRef; readOnly: boolean };

export type ComposeDestination =
	| (Base & { screen: 'editor'; title: string })
	| (Base & { screen: 'envEditor'; title: string })
	| (Base & { screen: 'service'; service: string; menu: boolean })
	| (Base & { screen: 'imageSettings'; service: string })
	| (Base & { screen: 'runtime'; service: string })
	| (Base & { screen: 'identity'; service: string })
	| (Base & { screen: 'nameResolution'; service: string })
	| (Base & { screen: 'pullPolicy'; service: string })
	| (Base & {
			screen: 'nativeFields';
			fieldPath: ComposeFieldPathComponent[];
			schemaPath: ComposeFieldPathComponent[];
			title: string;
			excluding: string[];
	  })
	| (Base & {
			screen: 'mapping';
			path: string[];
			title: string;
			resource: boolean;
			sensitive: boolean;
	  })
	| (Base & { screen: 'collection'; path: string[]; title: string; kind: ComposeEntryKind })
	| (Base & {
			screen: 'stringList';
			path: string[];
			title: string;
			allowsScalar: boolean;
			environmentFiles: boolean;
	  })
	| (Base & { screen: 'healthcheck'; path: string[] })
	| (Base & { screen: 'networkAttachments'; path: string[] })
	| (Base & { screen: 'networkAttachment'; path: string[]; name: string })
	| (Base & { screen: 'resourceList'; kind: string })
	| (Base & { screen: 'resourceForm'; kind: string; name: string })
	| (Base & { screen: 'envFile'; schemaPath: ComposeFieldPathComponent[] });

export type NativeFieldsDestination = Extract<ComposeDestination, { screen: 'nativeFields' }>;

const prefix = 'compose:';

function isDestination(value: unknown): value is ComposeDestination {
	return (
		typeof value === 'object' &&
		value !== null &&
		'screen' in value &&
		typeof value.screen === 'string' &&
		'binding' in value &&
		typeof value.binding === 'object' &&
		value.binding !== null &&
		'session' in value.binding &&
		typeof value.binding.session === 'string'
	);
}

export const encodeComposeDestination = (destination: ComposeDestination) =>
	prefix + JSON.stringify(destination);
export const isComposeDestination = (value: string) => value.startsWith(prefix);
export function decodeComposeDestination(value: string): ComposeDestination | undefined {
	if (!isComposeDestination(value)) return undefined;
	try {
		const destination: unknown = JSON.parse(value.slice(prefix.length));
		return isDestination(destination) ? destination : undefined;
	} catch {
		return undefined;
	}
}

export function nativeFieldsDestination(
	binding: ComposeBindingRef,
	path: string[],
	title: string,
	readOnly: boolean,
	excluding: string[] = [],
	schemaPath?: ComposeFieldPathComponent[]
): NativeFieldsDestination {
	const fieldPath = path.map((key) => ({ key }));
	return {
		screen: 'nativeFields',
		binding,
		fieldPath,
		schemaPath: schemaPath ?? fieldPath,
		title,
		readOnly,
		excluding
	};
}
