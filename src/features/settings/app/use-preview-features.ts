import { useStoredBool } from '@/core/storage';
import { composePreviewPreferenceKey } from '@/features/compose/model/compose-preview-session';
import { dragToMovePreferenceKey } from '@/features/projects/drag-to-move-model';
import { useDragToMoveAvailable } from '@/features/projects/use-drag-to-move';
import { useClientManager } from '@/stores/client-manager';

import { useSettingsNavigation } from '../shared/settings-routes';
import { AppSettingsRoutes } from './app-settings-routes';

export const ComposePreviewSession = {
	preferenceKey: composePreviewPreferenceKey
} as const;

export function usePreviewFeatures() {
	const navigation = useSettingsNavigation();
	const [nativeComposeEditor, setNativeComposeEditor] = useStoredBool(
		ComposePreviewSession.preferenceKey,
		false
	);
	const showsDragToMove = useDragToMoveAvailable();
	const [dragToMove, setDragToMove] = useStoredBool(dragToMovePreferenceKey, false);
	const refreshedDashboardPreview = useClientManager((s) => s.refreshedDashboardPreview);
	const setRefreshedDashboardPreview = useClientManager((s) => s.setRefreshedDashboardPreview);
	const allEnvironmentsPreview = useClientManager((s) => s.allEnvironmentsPreview);
	const usesV3Defaults = useClientManager((s) => s.apiGeneration === 'v3');
	const setAllEnvironmentsPreview = useClientManager((s) => s.setAllEnvironmentsPreview);

	return {
		nativeComposeEditor,
		setNativeComposeEditor,
		showsDragToMove,
		dragToMove,
		setDragToMove,
		refreshedDashboardPreview,
		setRefreshedDashboardPreview,
		allEnvironmentsPreview,
		setAllEnvironmentsPreview,
		usesV3Defaults,
		showDashboardIntroduction: () =>
			navigation.push(AppSettingsRoutes.refreshedDashboardIntroduction),
		showIntroduction: () => navigation.push(AppSettingsRoutes.allEnvironmentsIntroduction)
	};
}

export const PreviewFeaturesCopy = {
	composeFooter: 'Edit Compose files with native forms. YAML editing remains available.',
	dragToMoveFooter: 'Touch and hold a project, then drag it onto another agent.',
	dashboardFooter:
		"Replace the dashboard's agent cards with configurable widgets: health, attention, updates, live usage, the busiest containers, and every agent.",
	allEnvironmentsFooter:
		'Show resources from all enabled agents together. Agent switching is unavailable while this preview is on.'
} as const;
