import type {
	ProjectTransferCheck,
	ProjectTransferMode,
	ProjectTransferRequest,
	ProjectTransferResource,
	ProjectTransferResourceKind
} from '@/sdk/models/project/ProjectTransfer';

export type PermissionCheck = (perm: string, envID?: string | null) => boolean;

export interface TransferEnvironment {
	id: string;
	name?: string;
	status: string;
	enabled: boolean;
}

export const transferTargetPermissions = [
	'projects:create',
	'projects:read',
	'volumes:read',
	'networks:read',
	'containers:list'
] as const;

export function projectTransferTargets<Environment extends TransferEnvironment>(
	environments: readonly Environment[],
	sourceEnvironmentId: string,
	can: PermissionCheck
): Environment[] {
	return environments.filter(
		(environment) =>
			environment.enabled &&
			environment.id !== sourceEnvironmentId &&
			environment.status.trim().toLowerCase() === 'online' &&
			transferTargetPermissions.every((perm) => can(perm, environment.id))
	);
}

export function selectedTransferTarget(
	targets: readonly { id: string }[],
	selectedID: string
): string {
	return targets.some((target) => target.id === selectedID) ? selectedID : (targets[0]?.id ?? '');
}

export const transferModeOptions: { value: ProjectTransferMode; title: string }[] = [
	{ value: 'copy', title: 'Copy' },
	{ value: 'move', title: 'Move' }
];

export function transferRequest(args: {
	targetEnvironmentID: string;
	mode: ProjectTransferMode;
	name: string;
	includeVolumes: boolean;
	start: boolean;
}): ProjectTransferRequest {
	return {
		targetEnvironmentId: args.targetEnvironmentID,
		mode: args.mode,
		name: args.name.trim(),
		includeVolumes: args.includeVolumes,
		start: args.start
	};
}

export function transferRequestKey(request: ProjectTransferRequest): string {
	return [
		request.targetEnvironmentId,
		request.mode,
		request.name,
		request.includeVolumes ? '1' : '0',
		request.start ? '1' : '0'
	].join('\u0000');
}

export function transferRequestIsComplete(request: ProjectTransferRequest): boolean {
	return request.targetEnvironmentId !== '' && request.name !== '';
}

export function sortedTransferChecks(
	checks: readonly ProjectTransferCheck[]
): ProjectTransferCheck[] {
	return checks
		.map((check, index) => ({ check, index }))
		.sort((a, b) => {
			const lhs = a.check.severity === 'error' ? 0 : 1;
			const rhs = b.check.severity === 'error' ? 0 : 1;
			return lhs - rhs || a.index - b.index;
		})
		.map((entry) => entry.check);
}

const missingResourceKinds: Record<string, ProjectTransferResourceKind> = {
	external_volume_missing: 'volume',
	external_network_missing: 'network'
};

export function transferMissingResource(
	check: ProjectTransferCheck,
	targetEnvironmentID: string,
	can: PermissionCheck
): ProjectTransferResource | undefined {
	const kind = missingResourceKinds[check.code];
	const name = check.resource?.trim();
	if (kind === undefined || !name || targetEnvironmentID === '') return undefined;
	if (!can(`${kind}s:create`, targetEnvironmentID)) return undefined;
	return { targetEnvironmentId: targetEnvironmentID, kind, name };
}

export function transferCheckID(check: ProjectTransferCheck): string {
	return `${check.code}|${check.resource ?? ''}|${check.message}`;
}

export function transferSummary(args: {
	mode: ProjectTransferMode;
	projectName: string;
	environmentName: string;
	name: string;
}): string {
	const verb = args.mode === 'move' ? 'Move' : 'Copy';
	return `${verb} ${args.projectName} to ${args.environmentName} as ${args.name}.`;
}

export function transferStartedMessage(mode: ProjectTransferMode): string {
	return mode === 'move' ? 'Move started' : 'Copy started';
}
