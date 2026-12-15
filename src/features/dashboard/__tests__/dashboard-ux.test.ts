import { describe, expect, it } from 'vite-plus/test';

import {
	environmentStatusLabel,
	quickSwitchEnvironments,
	recordRecentEnvironment,
	type PickerEnvironment
} from '@/ui/components/environment-context.types';

import {
	canRunPinnedPrimaryAction,
	dashboardWarningMessage,
	freshnessLabel,
	pinnedQuickActions,
	type PinnedPermissions
} from '../dashboard-logic';

const makeEnvironment = (
	id: string,
	displayName: string,
	overrides: Partial<PickerEnvironment> = {}
): PickerEnvironment => ({
	id,
	displayName,
	apiUrl: `https://${id}.example.com`,
	status: 'online',
	enabled: true,
	...overrides
});

const allPermissions: PinnedPermissions = {
	canContainerLogs: true,
	canContainerStart: true,
	canContainerStop: true,
	canContainerRestart: true,
	canProjectLogs: true,
	canProjectDeploy: true,
	canProjectDown: true
};

const noPermissions: PinnedPermissions = {
	canContainerLogs: false,
	canContainerStart: false,
	canContainerStop: false,
	canContainerRestart: false,
	canProjectLogs: false,
	canProjectDeploy: false,
	canProjectDown: false
};

describe('dashboard freshness and warnings', () => {
	const fixedFormatter = {
		format: (value: number, unit: string) =>
			`${Math.abs(value)} ${unit}${Math.abs(value) === 1 ? '' : 's'} ago`
	};

	it('formats freshness timestamps using relativeTimeFormat', () => {
		const now = 1_700_000_000_000;
		expect(freshnessLabel(undefined, now, fixedFormatter)).toBeUndefined();
		expect(freshnessLabel(now, now, fixedFormatter)).toBe('Updated just now');
		expect(freshnessLabel(now + 5_000, now, fixedFormatter)).toBe('Updated just now');
		expect(freshnessLabel(now - 59_000, now, fixedFormatter)).toBe('Updated just now');
		expect(freshnessLabel(now - 60_000, now, fixedFormatter)).toBe('Updated 1 minute ago');
		expect(freshnessLabel(now - 4 * 60_000, now, fixedFormatter)).toBe('Updated 4 minutes ago');
		expect(freshnessLabel(now - 2 * 3_600_000, now, fixedFormatter)).toBe('Updated 2 hours ago');
		expect(freshnessLabel(now - 3 * 86_400_000, now, fixedFormatter)).toBe('Updated 3 days ago');
	});

	it('resolves dashboard warning priority for offline and stream failures', () => {
		expect(
			dashboardWarningMessage({
				catalogFailed: true,
				streamFailed: true,
				streamUnsupported: false,
				streamOffline: true,
				overviewFailed: true,
				hasOnlineEnvironment: true
			})
		).toBe('Could not load agents.');

		expect(
			dashboardWarningMessage({
				catalogFailed: false,
				streamFailed: true,
				streamUnsupported: false,
				streamOffline: true,
				overviewFailed: false,
				hasOnlineEnvironment: true
			})
		).toBe('Live updates paused. Counts may be out of date.');

		expect(
			dashboardWarningMessage({
				catalogFailed: false,
				streamFailed: true,
				streamUnsupported: true,
				streamOffline: true,
				overviewFailed: false,
				hasOnlineEnvironment: true
			})
		).toBe('Offline. Counts may be out of date.');

		expect(
			dashboardWarningMessage({
				catalogFailed: false,
				streamFailed: false,
				streamUnsupported: false,
				streamOffline: false,
				overviewFailed: true,
				hasOnlineEnvironment: true
			})
		).toBe('Some dashboard data could not be loaded.');

		expect(
			dashboardWarningMessage({
				catalogFailed: false,
				streamFailed: false,
				streamUnsupported: false,
				streamOffline: false,
				overviewFailed: true,
				hasOnlineEnvironment: false
			})
		).toBeUndefined();
	});
});

describe('quick agent switching', () => {
	it('records recent environments with deduplication and limit', () => {
		expect(recordRecentEnvironment(['b', 'c'], 'a', 3)).toEqual(['a', 'b', 'c']);
		expect(recordRecentEnvironment(['a', 'b', 'c'], 'b', 3)).toEqual(['b', 'a', 'c']);
		expect(recordRecentEnvironment(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
	});

	it('orders active first, then recent, then alphabetical enabled environments', () => {
		const environments = [
			makeEnvironment('d', 'Delta'),
			makeEnvironment('b', 'Bravo'),
			makeEnvironment('c', 'Charlie'),
			makeEnvironment('a', 'Alpha'),
			makeEnvironment('off', 'Disabled', { enabled: false })
		];
		const result = quickSwitchEnvironments(environments, 'c', ['d', 'off', 'c'], 3);
		expect(result.items.map((e) => e.id)).toEqual(['c', 'd', 'a']);
		expect(result.hasMore).toBe(true);
	});

	it('keeps a disabled active environment selectable and formats status labels', () => {
		const environments = [
			makeEnvironment('a', 'Alpha'),
			makeEnvironment('disabled-active', 'Legacy', { enabled: false, status: 'offline' })
		];
		const result = quickSwitchEnvironments(environments, 'disabled-active', [], 8);
		expect(result.items.map((e) => e.id)).toEqual(['disabled-active', 'a']);
		expect(result.hasMore).toBe(false);
		expect(environmentStatusLabel('online')).toBe('Online');
		expect(environmentStatusLabel('partially online')).toBe('Partially Online');
		expect(environmentStatusLabel('   ')).toBeUndefined();
	});
});

describe('pinned quick actions and permissions', () => {
	it('builds running container actions respecting permissions', () => {
		const running = { kind: 'container' as const, container: { state: 'running' } };
		expect(pinnedQuickActions(running, allPermissions)).toEqual([
			{ kind: 'logs', title: 'Logs', systemImage: 'text.alignleft' },
			{ kind: 'stop', title: 'Stop', systemImage: 'stop.fill', destructive: true },
			{ kind: 'restart', title: 'Restart', systemImage: 'arrow.clockwise' }
		]);
		expect(
			pinnedQuickActions(running, {
				...noPermissions,
				canContainerLogs: true,
				canContainerRestart: true
			}).map((a) => a.kind)
		).toEqual(['logs', 'restart']);
		expect(pinnedQuickActions(running, noPermissions).map((a) => a.kind)).toEqual(['open']);
	});

	it('builds stopped container actions respecting permissions', () => {
		const stopped = { kind: 'container' as const, container: { state: 'exited' } };
		expect(pinnedQuickActions(stopped, allPermissions)).toEqual([
			{ kind: 'logs', title: 'Logs', systemImage: 'text.alignleft' },
			{ kind: 'start', title: 'Start', systemImage: 'play.fill' }
		]);
		expect(
			pinnedQuickActions(stopped, { ...noPermissions, canContainerStart: true }).map((a) => a.kind)
		).toEqual(['start']);
		expect(pinnedQuickActions(stopped, noPermissions).map((a) => a.kind)).toEqual(['open']);
	});

	it('builds project actions with Open and permission-gated Logs', () => {
		const project = { kind: 'project' as const, project: { status: 'running' } };
		expect(pinnedQuickActions(project, allPermissions)).toEqual([
			{ kind: 'open', title: 'Open', systemImage: 'info.circle' },
			{ kind: 'logs', title: 'Logs', systemImage: 'text.alignleft' }
		]);
		expect(pinnedQuickActions(project, noPermissions)).toEqual([
			{ kind: 'open', title: 'Open', systemImage: 'info.circle' }
		]);
	});

	it('checks primary action permissions for containers and projects', () => {
		const runningContainer = { kind: 'container' as const, container: { state: 'running' } };
		const stoppedContainer = { kind: 'container' as const, container: { state: 'exited' } };
		const runningProject = { kind: 'project' as const, project: { status: 'running' } };
		const stoppedProject = { kind: 'project' as const, project: { status: 'stopped' } };

		expect(
			canRunPinnedPrimaryAction(runningContainer, { ...noPermissions, canContainerStop: true })
		).toBe(true);
		expect(
			canRunPinnedPrimaryAction(runningContainer, { ...noPermissions, canContainerStart: true })
		).toBe(false);
		expect(
			canRunPinnedPrimaryAction(stoppedContainer, { ...noPermissions, canContainerStart: true })
		).toBe(true);
		expect(
			canRunPinnedPrimaryAction(runningProject, { ...noPermissions, canProjectDown: true })
		).toBe(true);
		expect(
			canRunPinnedPrimaryAction(stoppedProject, { ...noPermissions, canProjectDeploy: true })
		).toBe(true);
		expect(canRunPinnedPrimaryAction(stoppedProject, noPermissions)).toBe(false);
	});
});
