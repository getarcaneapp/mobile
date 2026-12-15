import { useEffect, useState, useMemo } from 'react';
import { usePermissionCheck } from '@/core/auth/permissions';
import { mapWithConcurrency } from '@/core/networking/pagination-loader';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { showToast, Toasts } from '@/ui/toast';
import { differingSettings } from './environment-settings';

export function useAgentComparison(id: string, values: Record<string, string>) {
	const [enabled, setEnabled] = useState(false);
	const [comparison, setComparison] = useState<Set<string>>();
	const can = usePermissionCheck();
	const client = useClientManager((s) => s.client);
	const environments = useEnvironmentsStore((s) => s.environments);
	const targets = useMemo(
		() =>
			environments
				.filter(
					(e) =>
						e.id !== id &&
						e.enabled &&
						environmentIsOnline(e) &&
						can(Permission.EnvironmentSettings.read, e.id)
				)
				.map((e) => e.id),
		[environments, id, can]
	);
	const available = targets.length > 0;
	useEffect(() => {
		setComparison(undefined);
		if (!enabled || !client || !available) return;
		let cancelled = false;
		void mapWithConcurrency(targets, 4, async (envID) => {
			if (cancelled) return [];
			const settings = await client.settings.getSettings({ envID });
			return differingSettings(values, settings);
		}).then(
			(results) => {
				if (!cancelled) setComparison(new Set(results.flat()));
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
	}, [enabled, client, available, targets, values]);
	return {
		available,
		comparison,
		title: !enabled
			? 'Compare Online Agents'
			: comparison
				? `Stop Comparing (${targets.length + 1} agents)`
				: 'Comparing…',
		toggle: () => setEnabled(!enabled)
	};
}
