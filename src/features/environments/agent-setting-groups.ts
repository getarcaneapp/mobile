import { isScheduleKey } from '@/features/jobs/job-schedule-keys';
import type { PublicSetting, SettingLockReason } from '@/sdk/models/settings/Settings';
import { optionLabel, type SettingFieldDef } from '@/ui/components/settings-form.types';

export type AgentSettings = {
	id: string;
	name: string;
	readOnly?: boolean;
	schedulesReadOnly?: boolean;
	settings: PublicSetting[];
};
export type MixedValues = Record<string, { value: string; label: string; agents: string[] }[]>;

const isReadOnly = (entry: AgentSettings, key: string) =>
	isScheduleKey(key) ? entry.schedulesReadOnly : entry.readOnly;

function valueLabel(field: SettingFieldDef, value: string) {
	if (!value) return 'Not set';
	if (field.type.kind === 'boolean') return value === 'true' ? 'Enabled' : 'Disabled';
	return field.type.kind === 'select' ? optionLabel(value) : value;
}

export function agentSettingGroups(entries: AgentSettings[], fields: SettingFieldDef[]) {
	const values: Record<string, string> = {};
	const locks: Record<string, SettingLockReason> = {};
	const mixed: MixedValues = {};
	const singleOnly = new Set<string>();
	for (const field of fields) {
		const { key } = field;
		const groups = new Map<string, string[]>();
		for (const entry of entries) {
			const setting = entry.settings.find((s) => s.key === key);
			if (!setting || setting.scope !== 'environment') continue;
			if (
				setting.sensitive ||
				key === 'autoUpdateMode' ||
				key === 'autoHealMode' ||
				field.type.kind === 'password' ||
				field.type.kind === 'containerMultiSelect' ||
				field.type.kind === 'networkSelect'
			) {
				singleOnly.add(key);
				break;
			}
			if (isReadOnly(entry, key)) locks[key] = 'readOnly';
			if (setting.locked) locks[key] = setting.lockReason ?? 'env';
			if (
				key === 'autoUpdate' &&
				entry.settings.some((s) => s.key === 'pollingEnabled' && s.value === 'false')
			)
				singleOnly.add(key);
			const names = groups.get(setting.value) ?? [];
			names.push(entry.name);
			groups.set(setting.value, names);
		}
		if (singleOnly.has(key) || !groups.size) {
			singleOnly.add(key);
			continue;
		}
		const [only, ...others] = groups.keys();
		if (only !== undefined && others.length === 0) values[key] = only;
		else
			mixed[key] = [...groups].map(([value, agents]) => ({
				value,
				label: valueLabel(field, value),
				agents
			}));
	}
	return { values, locks, mixed, singleOnly };
}

export function agentSettingPatch(entry: AgentSettings, changes: Record<string, string>) {
	const patch: Record<string, string> = {};
	for (const setting of entry.settings) {
		const next = changes[setting.key];
		if (
			setting.scope === 'environment' &&
			!isReadOnly(entry, setting.key) &&
			!setting.sensitive &&
			!setting.locked &&
			typeof next === 'string' &&
			next !== setting.value
		)
			patch[setting.key] = next;
	}
	return patch;
}
