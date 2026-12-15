import { CronExpression } from '@/features/jobs/cron-expression';
import {
	environmentDockerSections,
	environmentFeatureSections,
	environmentStorageSections,
	environmentMetricsSections,
	settingBool,
	type SettingFieldDef,
	type SettingsCategoryDef,
	type SettingsSectionDef
} from '@/ui/components/settings-form.types';

function category(
	id: string,
	title: string,
	icon: string,
	sections: SettingsSectionDef[]
): SettingsCategoryDef {
	return { id, title, icon, sections, summary: '' };
}

export const agentCategories = [
	category('features', 'Features', 'switch.2', environmentFeatureSections),
	category('storage', 'Storage', 'externaldrive', environmentStorageSections),
	category('docker', 'Docker', 'shippingbox.fill', environmentDockerSections),
	category('metrics', 'Metrics', 'waveform.path.ecg', environmentMetricsSections)
];

function job(
	enabled: string,
	schedule: string,
	title: string,
	icon: string,
	options: SettingFieldDef[] = [],
	extra: SettingsSectionDef[] = []
) {
	const fields: SettingFieldDef[] = [
		{ key: enabled, label: 'Enabled', type: { kind: 'boolean' } },
		{ key: schedule, label: 'Schedule', type: { kind: 'cron' }, stacked: true },
		...options
	];
	return {
		...category(enabled, title, icon, [
			{
				id: enabled,
				title,
				fields: fields.map((field) => ({ ...field, hiddenWhenUnsupported: true }))
			},
			...extra
		]),
		schedule
	};
}

function containerScope(prefix: 'autoUpdate' | 'autoHeal'): SettingFieldDef[] {
	return [
		{
			key: `${prefix}Mode`,
			label: 'Container Mode',
			type: { kind: 'select', options: ['exclude', 'include'] }
		},
		{
			key: `${prefix}ExcludedContainers`,
			label: 'Containers',
			type: { kind: 'containerMultiSelect' }
		}
	];
}

export const automationCategories = [
	job(
		'pollingEnabled',
		'pollingInterval',
		'Image Update Watcher',
		'dot.radiowaves.left.and.right',
		[
			{ key: 'imageEventWatcherEnabled', label: 'Image Event Watcher', type: { kind: 'boolean' } },
			{
				key: 'githubToken',
				label: 'GitHub Token',
				type: { kind: 'password' },
				description: 'Optional. Raises the rate limit for fetching release notes.'
			}
		]
	),
	job('autoUpdate', 'autoUpdateInterval', 'Auto Update', 'arrow.triangle.2.circlepath', [
		{
			key: 'autoUpdateDelay',
			label: 'Minimum Image Age (hours)',
			type: { kind: 'number' },
			minValue: 0,
			maxValue: 8760
		},
		{
			key: 'pruneAfterUpdating',
			label: 'Prune After Updating',
			type: { kind: 'boolean' },
			description: 'Remove the previous image if no container uses it.'
		},
		...containerScope('autoUpdate')
	]),
	job(
		'scheduledPruneEnabled',
		'scheduledPruneInterval',
		'Scheduled Prune',
		'scissors',
		[],
		environmentDockerSections.filter((section) => section.id === 'prune-options')
	),
	job(
		'vulnerabilityScanEnabled',
		'vulnerabilityScanInterval',
		'Vulnerability Scan',
		'shield.lefthalf.filled'
	),
	job(
		'imageAutoPatchEnabled',
		'imageAutoPatchInterval',
		'Image Auto-Patch',
		'wrench.and.screwdriver',
		[
			{ key: 'imageAutoPatchRefresh', label: 'Refresh Upstream Images', type: { kind: 'boolean' } },
			{ key: 'imageAutoPatchDeploy', label: 'Deploy Verified Images', type: { kind: 'boolean' } },
			{
				key: 'imageAutoPatchApproval',
				label: 'Require Approval',
				type: { kind: 'boolean' },
				visibleWhen: { key: 'imageAutoPatchDeploy', value: 'true' }
			},
			{
				key: 'imageAutoPatchSources',
				label: 'Source Images',
				type: { kind: 'textarea' },
				description: 'Separate image references with commas.'
			}
		]
	),
	job('autoHealEnabled', 'autoHealInterval', 'Auto-Heal', 'heart.text.square.fill', [
		...containerScope('autoHeal'),
		{ key: 'autoHealMaxRestarts', label: 'Max Restarts', type: { kind: 'number' } },
		{ key: 'autoHealRestartWindow', label: 'Restart Window (min)', type: { kind: 'number' } }
	])
];

export function differingSettings(
	values: Record<string, string>,
	settings: readonly { key: string; value: string; sensitive?: boolean; scope?: string }[]
) {
	return settings
		.filter(
			({ key, value, sensitive, scope }) =>
				(!scope || scope === 'environment') &&
				!sensitive &&
				values[key] !== undefined &&
				values[key] !== value
		)
		.map(({ key }) => key);
}

export function comparisonSummary(category: SettingsCategoryDef, mixed?: Set<string>) {
	if (!mixed) return '';
	const labels = category.sections.flatMap((section) =>
		section.fields
			.filter((field) => field.type.kind !== 'password' && mixed.has(field.key))
			.map((field) => field.label)
	);
	return labels.length ? `Mixed: ${labels.join(', ')}` : '';
}

export function automationRows(values: Record<string, string>, mixed?: Set<string>) {
	return automationCategories
		.filter(
			({ id }) =>
				values[id] !== undefined &&
				(values.featureVulnerabilityManagementEnabled !== 'false' ||
					(id !== 'imageAutoPatchEnabled' && id !== 'vulnerabilityScanEnabled'))
		)
		.map((item) => {
			const { id, title, icon, schedule } = item;
			const raw = values[schedule];
			const enabled = settingBool(values[id] ?? '') ? 'On' : 'Off';
			return {
				id,
				title,
				icon,
				summary: [
					[
						mixed?.has(id) ? '' : enabled,
						raw && !mixed?.has(schedule) ? (CronExpression.readable(raw) ?? raw) : ''
					]
						.filter(Boolean)
						.join(' · '),
					comparisonSummary(item, mixed)
				]
					.filter(Boolean)
					.join('\n')
			};
		});
}
