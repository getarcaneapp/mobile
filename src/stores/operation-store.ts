import * as Haptics from 'expo-haptics';
import { useStore } from 'zustand';

import { LiveActivities } from '@/core/live-activities';
import { onSessionEnd, useClientManager } from '@/stores/client-manager';
import {
	dismissToast,
	finishActivityToast,
	showActivityToast,
	showToast,
	Toasts
} from '@/ui/toast';
import { useToastPresenter } from '@/ui/toast/presenter';

import { openCurrentTabOperationSheet } from './operation-sheet';
import {
	createOperationStore,
	displayStreamEventText,
	streamOperationEvents,
	type OperationKind,
	type OperationRunContext,
	type OperationState,
	type ProjectDeploymentSubKind,
	type StartOperationConfig,
	type TrackedOperation,
	type UpdaterOperationData
} from './operation-store-core';

const store = createOperationStore({
	hasClient: () => useClientManager.getState().client !== undefined,
	clientGeneration: () => useClientManager.getState().clientGeneration,
	openDefaultSheet: openCurrentTabOperationSheet,
	showActivityToast: (id, title, progress, tapAction) =>
		showActivityToast(id, title, progress, tapAction),
	finishActivityToast: (id, title, state) => finishActivityToast(id, title, state),
	dismissActivityToast: (id) => {
		if (useToastPresenter.getState().activeToast?.activityID === id) dismissToast();
	},
	showInfoToast: (title, action) =>
		showToast({
			...Toasts.info(title),
			actionTitle: action?.title,
			action: action?.onPress
		}),
	showErrorToast: (title, action) =>
		showToast({
			...Toasts.error(title),
			actionTitle: action?.title,
			action: action?.onPress
		}),
	startLiveActivity: (id, meta, state) => LiveActivities.start(id, meta, state),
	updateLiveActivity: (id, state) => LiveActivities.update(id, state),
	finishLiveActivity: (id, outcome, progress) => LiveActivities.finish(id, outcome, progress),
	notifyHaptic: (kind) => {
		const type =
			kind === 'success'
				? Haptics.NotificationFeedbackType.Success
				: Haptics.NotificationFeedbackType.Warning;
		void Haptics.notificationAsync(type).catch(() => {});
	}
});

export function useOperationStore<T>(selector: (state: OperationState) => T): T {
	return useStore(store, selector);
}

useOperationStore.getState = store.getState;
useOperationStore.setState = store.setState;
useOperationStore.subscribe = store.subscribe;

onSessionEnd(async () => {
	useOperationStore.getState().abandon();
});

export {
	displayStreamEventText,
	streamOperationEvents,
	type OperationKind,
	type OperationRunContext,
	type OperationState,
	type ProjectDeploymentSubKind,
	type StartOperationConfig,
	type TrackedOperation,
	type UpdaterOperationData
};
