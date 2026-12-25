import { hasPermission } from '@/core/auth/permissions';
import { mapWithConcurrency } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { environmentDisplayName, useEnvironmentsStore } from '@/stores/environments-store';
import { agentSettingPatch, type AgentSettings } from './agent-setting-groups';

export type SettingsScopeOption = { id: string; name: string; offline: boolean };

export function settingsScopeOptions(): SettingsScopeOption[] {
	if (useClientManager.getState().apiGeneration !== 'v3') return [];
	return useEnvironmentsStore
		.getState()
		.enabledEnvironments()
		.filter((agent) => hasPermission(Permission.EnvironmentSettings.read, agent.id))
		.map((agent) => ({
			id: agent.id,
			name: environmentDisplayName(agent),
			offline: !environmentIsOnline(agent)
		}));
}

export async function loadAgentSettings(client: ArcaneClient, options: SettingsScopeOption[]) {
	const targets = options.filter((option) => !option.offline);
	if (!targets.length) throw new Error('Agent offline');
	return mapWithConcurrency(targets, 4, async (agent) => {
		if (client !== useClientManager.getState().client)
			throw new Error('Server changed. Reload settings.');
		const settings = await client.settings.getSettings({ envID: agent.id });
		if (!settings.some((setting) => setting.scope === 'environment'))
			throw new Error(`Cannot verify setting scope for ${agent.name}. Edit this agent separately.`);
		return {
			id: agent.id,
			name: agent.name,
			settings: settings
				.filter((setting) => setting.scope === 'environment')
				.map((setting) => (setting.sensitive ? { ...setting, value: '' } : setting)),
			readOnly: !hasPermission(Permission.EnvironmentSettings.update, agent.id)
		};
	});
}

export async function saveAgentSettings(
	client: ArcaneClient,
	entries: AgentSettings[],
	changes: Record<string, string>
) {
	if (!entries.length) throw new Error('Reload agent settings.');
	const online = new Set(
		settingsScopeOptions()
			.filter((option) => !option.offline)
			.map((option) => option.id)
	);
	const pending = entries
		.map((entry) => ({ entry, body: agentSettingPatch(entry, changes) }))
		.filter(({ body }) => Object.keys(body).length);
	if (
		pending.some(
			({ entry }) =>
				!online.has(entry.id) || !hasPermission(Permission.EnvironmentSettings.update, entry.id)
		)
	)
		throw new Error('An agent is offline or read-only. Check access before saving.');
	const failures = await mapWithConcurrency(pending, 4, async ({ entry, body }) => {
		if (
			client !== useClientManager.getState().client ||
			!hasPermission(Permission.EnvironmentSettings.update, entry.id)
		)
			return entry.name;
		try {
			await client.settings.updateSettings({ envID: entry.id, body });
			entry.settings = entry.settings.map((s) => {
				const value = body[s.key];
				return value === undefined ? s : { ...s, value };
			});
			return undefined;
		} catch {
			return entry.name;
		}
	});
	const failed = failures.filter((name) => name !== undefined);
	if (failed.length)
		throw new Error(`Could not save: ${failed.join(', ')}. Retry to finish saving.`);
}
