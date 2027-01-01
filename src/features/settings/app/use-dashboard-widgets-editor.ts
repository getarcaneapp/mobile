import { useRouter } from 'expo-router';

import { useDashboardLayout } from '@/features/dashboard/use-dashboard-layout';
import { useTabStackGroup } from '@/features/navigation/tab-stack-group';

import { AppSettingsRoutes } from './app-settings-routes';

export function useDashboardWidgetsEditor() {
	const layout = useDashboardLayout();
	const router = useRouter();
	const group = useTabStackGroup('(dashboard)');
	const open = (params?: { id: string }) =>
		router.push({
			pathname: `/(tabs)/${group}/${AppSettingsRoutes.dashboardWidget}` as never,
			params
		});
	return {
		layout,
		createWidget: () => open(),
		editWidget: (id: string) => open({ id })
	};
}
