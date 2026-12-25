import { useEffect, useState } from 'react';
import { usePermissionCheck } from '@/core/auth/permissions';
import { mapWithConcurrency } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { showToast, Toasts } from '@/ui/toast';
import { differingSettings } from './environment-settings';

export function useAgentComparison(id: string, values: Record<string, string>) {
	const [enabled, setEnabled] = useState(false);
	const [result, setResult] = useState<{
		client: ArcaneClient;
		targetsKey: string;
		values: Record<string, string>;
		differing: Set<string>;
	}>();
	const can = usePermissionCheck();
	const client = useClientManager((s) => s.client);
	const environments = useEnvironmentsStore((s) => s.environments);
	const targetsKey = environments
		.filter(
			(e) =>
				e.id !== id &&
				e.enabled &&
				environmentIsOnline(e) &&
				can(Permission.EnvironmentSettings.read, e.id)
		)
		.map((e) => e.id)
		.join(',');
	useEffect(() => {
		if (!enabled || !client || !targetsKey) return;
		let cancelled = false;
		void mapWithConcurrency(targetsKey.split(','), 4, async (envID) => {
			if (cancelled) return [];
			const settings = await client.settings.getSettings({ envID });
			return differingSettings(values, settings);
		}).then(
			(results) => {
				if (!cancelled)
					setResult({ client, targetsKey, values, differing: new Set(results.flat()) });
			},
			() => {
				if (cancelled) return;
				cancelled = true;
				setEnabled(false);
				showToast(Toasts.error('Could not compare settings across agents.'));
			}
		);
		return () => {
			cancelled = true;
		};
	}, [enabled, client, targetsKey, values]);
	const comparison =
		enabled &&
		result?.client === client &&
		result?.targetsKey === targetsKey &&
		result?.values === values
			? result?.differing
			: undefined;
	return {
		available: targetsKey !== '',
		comparison,
		title: !enabled
			? 'Compare Online Agents'
			: comparison
				? `Stop Comparing (${targetsKey.split(',').length + 1} agents)`
				: 'Comparing…',
		toggle: () => {
			setResult(undefined);
			setEnabled(!enabled);
		}
	};
}
