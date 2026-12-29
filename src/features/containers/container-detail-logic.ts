import { formattedISO8601 } from '@/core/date-formatting';
import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { hostAddress, mergePortBindings } from '@/core/port-bindings';
import type { ContainerMount, ContainerPort } from '@/sdk/models/container/Container';
import type { ContainerDetails } from '@/sdk/models/container/ContainerDetails';

import { capitalized } from './container-model';

export type ContainerPortRow = { id: string; title: string; address?: string };

export function containerPortRows(ports: readonly ContainerPort[]): ContainerPortRow[] {
	return mergePortBindings(ports, (port) => ({
		ip: port.ip,
		hostPort: port.publicPort,
		containerPort: port.privatePort,
		protocol: port.type
	}))
		.map(({ key, items: [port] }) => ({ key, port }))
		.sort(({ port: a }, { port: b }) =>
			a.privatePort !== b.privatePort
				? a.privatePort - b.privatePort
				: a.type < b.type
					? -1
					: a.type > b.type
						? 1
						: 0
		)
		.map(({ key, port }) => ({
			id: key,
			title: `${port.privatePort}/${port.type}`,
			address: publishedPortAddress(port)
		}));
}

export function publishedPortAddress(port: ContainerPort): string | undefined {
	return (port.publicPort ?? 0) > 0 ? hostAddress(port.ip, port.publicPort) : undefined;
}

export function isDockerTimestampSet(value: string | undefined): value is string {
	if (value === undefined || value.trim() === '') return false;
	if (value.startsWith('0001-01-01')) return false;
	const time = Date.parse(value);
	return Number.isNaN(time) || new Date(time).getUTCFullYear() >= 1970;
}

const uptimeUnits: [number, string][] = [
	[365 * 86_400, 'year'],
	[30 * 86_400, 'month'],
	[7 * 86_400, 'week'],
	[86_400, 'day'],
	[3_600, 'hour'],
	[60, 'minute'],
	[1, 'second']
];

export function uptimeText(startedAt: string | undefined, now: number): string | undefined {
	if (!isDockerTimestampSet(startedAt)) return undefined;
	const started = Date.parse(startedAt);
	if (Number.isNaN(started)) return undefined;
	const seconds = Math.max(Math.floor((now - started) / 1000), 0);
	if (seconds < 1) return 'Up less than a second';
	for (const [size, unit] of uptimeUnits) {
		if (seconds >= size) {
			const count = Math.floor(seconds / size);
			return `Up ${count} ${unit}${count === 1 ? '' : 's'}`;
		}
	}
	return undefined;
}

export function healthPresentation(status: string) {
	const trimmed = status.trim();
	const displayStatus = trimmed === '' ? 'Unknown' : capitalized(trimmed);
	const lower = displayStatus.toLowerCase();
	return {
		displayStatus,
		symbol: lower === 'unhealthy' ? 'heart.slash.fill' : 'heart.fill',
		color:
			lower === 'healthy'
				? 'green'
				: lower === 'unhealthy'
					? 'red'
					: lower === 'starting'
						? 'orange'
						: 'secondary'
	} as const;
}

export const formattedDetailDate = (value: string) =>
	formattedISO8601(value, 'abbreviated', 'shortened');
export const formattedHealthDate = (value: string) =>
	formattedISO8601(value, 'abbreviated', 'standard');

export type ConfigRow =
	| { kind: 'label'; title: string; value: string }
	| { kind: 'monospaced'; title: string; value: string }
	| { kind: 'link'; title: string; systemImage: string; page: 'env' | 'labels' };

export function configRows(details: ContainerDetails): ConfigRow[] {
	const rows: ConfigRow[] = [];
	const config = details.config;
	if (details.image !== '') rows.push({ kind: 'monospaced', title: 'Image', value: details.image });
	if (config.cmd && config.cmd.length > 0)
		rows.push({ kind: 'monospaced', title: 'Command', value: config.cmd.join(' ') });
	if (config.workingDir)
		rows.push({ kind: 'monospaced', title: 'Working Dir', value: config.workingDir });
	if (config.user) rows.push({ kind: 'label', title: 'User', value: config.user });
	if (config.env && config.env.length > 0) {
		rows.push({
			kind: 'link',
			title: `Environment (${config.env.length})`,
			systemImage: 'list.bullet.rectangle',
			page: 'env'
		});
	}
	const labelCount = Object.keys(details.labels ?? {}).length;
	if (labelCount > 0)
		rows.push({
			kind: 'link',
			title: `Labels (${labelCount})`,
			systemImage: 'tag',
			page: 'labels'
		});
	return rows;
}

const restartPolicyTitles: Record<string, string> = {
	no: 'Never',
	always: 'Always',
	'unless-stopped': 'Unless Stopped',
	'on-failure': 'On Failure'
};

export function restartPolicyTitle(policy: string) {
	return restartPolicyTitles[policy] ?? policy;
}

export function hostConfigRows(details: ContainerDetails) {
	const host = details.hostConfig;
	const rows: { title: string; value: string; monospacedDigit?: boolean }[] = [];
	if (host.networkMode !== undefined) rows.push({ title: 'Network Mode', value: host.networkMode });
	if (host.restartPolicy !== undefined)
		rows.push({ title: 'Restart Policy', value: restartPolicyTitle(host.restartPolicy) });
	if ((host.memory ?? 0) > 0)
		rows.push({
			title: 'Memory Limit',
			value: formatFileBytes(host.memory ?? 0),
			monospacedDigit: true
		});
	if (host.privileged === true) rows.push({ title: 'Privileged', value: 'Yes' });
	return {
		rows,
		mounts: details.mounts,
		isEmpty: rows.length === 0 && details.mounts.length === 0
	};
}

export function runtimeRows(details: ContainerDetails, isRunning: boolean) {
	const state = details.state;
	const rows: { title: string; value: string; monospacedDigit?: boolean }[] = [
		{ title: 'Status', value: capitalized(state.status) }
	];
	if (isDockerTimestampSet(state.startedAt))
		rows.push({ title: 'Started', value: formattedDetailDate(state.startedAt) });
	if (!isRunning && isDockerTimestampSet(state.finishedAt))
		rows.push({ title: 'Finished', value: formattedDetailDate(state.finishedAt) });
	if (state.exitCode !== undefined && !isRunning)
		rows.push({ title: 'Exit Code', value: String(state.exitCode), monospacedDigit: true });
	return rows;
}

export function networkRows(details: ContainerDetails) {
	return Object.entries(details.networkSettings.networks)
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([name, endpoint]) => ({
			name,
			ip: endpoint.ipAddress || undefined,
			mac: endpoint.macAddress || undefined
		}));
}

export function mountRows(mount: ContainerMount) {
	const rows: { title: string; value: string; monospaced?: boolean }[] = [
		{ title: 'Type', value: mount.type }
	];
	if (mount.name) rows.push({ title: 'Name', value: mount.name });
	if (mount.source) rows.push({ title: 'Source', value: mount.source, monospaced: true });
	rows.push({ title: 'Destination', value: mount.destination, monospaced: true });
	if (mount.rw !== undefined)
		rows.push({ title: 'Access', value: mount.rw ? 'Read and write' : 'Read only' });
	if (mount.mode) rows.push({ title: 'Mode', value: mount.mode });
	if (mount.driver) rows.push({ title: 'Driver', value: mount.driver });
	if (mount.propagation) rows.push({ title: 'Propagation', value: mount.propagation });
	return rows;
}
