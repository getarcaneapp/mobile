import { useLocalSearchParams } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import { NotificationTestType, NotificationProvider } from '@/sdk/models/notification/Notification';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads } from '../shared/settings-routes';
import { discordWebhookError } from './discord-webhook';
import {
	hasStoredCredential,
	keepsDiscordWebhook,
	NotificationProviderFormState,
	providerDisplayName,
	StableHeaderRow,
	StableStringRow,
	withDiscordWebhook,
	type EventSubscriptions
} from './notification-provider-models';
import { useNotificationEventSupport } from './notification-event-support';
import { supportedTestTypes } from './notification-event-types';
import type { NotificationProviderFormPayload } from './use-notification-settings';

type StringRowsKey = 'recipients' | 'tags' | 'devices';

export function useNotificationProviderForm() {
	const params = useLocalSearchParams<{
		provider?: string;
		payload?: string;
	}>();
	const [payload] = useState(() =>
		settingsPayloads.get<NotificationProviderFormPayload>(params.payload)
	);
	useEffect(() => () => settingsPayloads.delete(params.payload), [params.payload]);
	const provider =
		payload?.provider ??
		NotificationProvider.allCases.find((known) => known === params.provider) ??
		'generic';
	const existing = payload?.existing;

	const client = useClientManager((s) => s.client);
	const [environmentID] = useState(
		() => payload?.environmentID ?? useClientManager.getState().activeEnvironmentID
	);
	const supportsPost26Features = useClientManager((s) => s.supportsPost26MobileFeatures);
	const eventSupport = useNotificationEventSupport();

	const [state, setState] = useState(() => NotificationProviderFormState.make(provider, existing));
	const [originalState, setOriginalState] = useState(state);
	const [isSaving, setIsSaving] = useState(false);
	const [isTesting, setIsTesting] = useState(false);
	const [formError, setFormError] = useFormError();
	const [selectedTestType, setSelectedTestType] = useState<NotificationTestType>(
		NotificationTestType.simple
	);
	const [isAdvancedExpanded, setIsAdvancedExpanded] = useState(false);
	const [showsSaveBeforeTestConfirmation, setShowsSaveBeforeTestConfirmation] = useState(false);

	const latest = useRef({ state, originalState });
	useLayoutEffect(() => {
		latest.current = { state, originalState };
	});

	const hasChanges = !NotificationProviderFormState.equals(state, originalState);
	const leave = useUnsavedChanges(hasChanges);
	const storedCredential = hasStoredCredential(existing);
	const isValid =
		!state.enabled || NotificationProviderFormState.isValid(state, provider, storedCredential);

	const update = <Key extends keyof NotificationProviderFormState>(
		key: Key,
		value: NotificationProviderFormState[Key]
	) => setState((current) => ({ ...current, [key]: value }));
	const updateEvent = (key: keyof EventSubscriptions, value: boolean) =>
		setState((current) => ({
			...current,
			events: { ...current.events, [key]: value }
		}));

	const rows = {
		add: (key: StringRowsKey) =>
			setState((current) => ({
				...current,
				[key]: [...current[key], StableStringRow.make()]
			})),
		set: (key: StringRowsKey, id: string, value: string) =>
			setState((current) => ({
				...current,
				[key]: current[key].map((row) => (row.id === id ? { ...row, value } : row))
			})),
		remove: (key: StringRowsKey, indices: number[]) =>
			setState((current) => ({
				...current,
				[key]: current[key].filter((_, index) => !indices.includes(index))
			}))
	};

	const headers = {
		add: () =>
			setState((current) => ({
				...current,
				headers: [...current.headers, StableHeaderRow.make()]
			})),
		set: (id: string, change: { name?: string; value?: string }) =>
			setState((current) => ({
				...current,
				headers: current.headers.map((row) => (row.id === id ? { ...row, ...change } : row))
			})),
		remove: (indices: number[]) =>
			setState((current) => ({
				...current,
				headers: current.headers.filter((_, index) => !indices.includes(index))
			}))
	};

	const revertChanges = () => {
		setState(latest.current.originalState);
		setFormError(undefined);
	};

	const save = async (dismissAfterSave: boolean): Promise<boolean> => {
		if (isSaving) return false;
		const current = latest.current.state;
		const currentIsValid =
			!current.enabled ||
			NotificationProviderFormState.isValid(current, provider, storedCredential);
		if (!client || !currentIsValid) return false;
		const resolved = provider === 'discord' ? withDiscordWebhook(current) : current;
		if (!resolved && current.enabled) {
			setFormError(discordWebhookError);
			return false;
		}
		const saved = resolved ?? current;
		setIsSaving(true);
		setFormError(undefined);
		const notifySaved = async () => {
			await payload?.onSaved();
		};
		return await withCleanup(
			async () => {
				try {
					await client.notifications.upsertSettings({
						body: {
							enabled: saved.enabled,
							config: NotificationProviderFormState.configuration(
								saved,
								provider,
								supportsPost26Features
							)
						},
						envID: environmentID
					});
					setOriginalState(saved);
					if (provider === 'discord') {
						setState((edited) => ({
							...edited,
							webhookID: saved.webhookID,
							token: saved.token
						}));
					}
					await notifySaved();
					if (dismissAfterSave) {
						showToast(Toasts.success('Notification settings saved'));
						leave();
					}
					return true;
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
					return false;
				}
			},
			() => setIsSaving(false)
		);
	};

	const testNotification = async () => {
		if (!client) return;
		const { state: current, originalState: original } = latest.current;
		if (!NotificationProviderFormState.equals(current, original)) {
			const saved = await save(false);
			if (!saved) return;
		}

		setIsTesting(true);
		await withCleanup(
			async () => {
				try {
					const response = await client.notifications.test({
						provider,
						type: selectedTestType,
						envID: environmentID
					});
					if (response.warning) {
						showToast(Toasts.info(response.warning));
					} else {
						showToast(Toasts.success('Test notification sent'));
					}
				} catch (error) {
					showToast(Toasts.error(friendlyErrorMessage(error)));
				}
			},
			() => setIsTesting(false)
		);
	};

	const sendTest = () => {
		if (hasChanges) setShowsSaveBeforeTestConfirmation(true);
		else void testNotification();
	};

	return {
		provider,
		title: providerDisplayName[provider],
		isNew: existing === undefined,
		supportsPost26Features,
		eventSupport,
		testTypeOptions: supportedTestTypes(NotificationTestType.allCases, eventSupport),
		state,
		update,
		updateEvent,
		rows,
		headers,
		hasChanges,
		isValid,
		storedCredential,
		isSaving,
		isTesting,
		formError,
		selectedTestType,
		setSelectedTestType,
		isAdvancedExpanded,
		setIsAdvancedExpanded,
		showsSaveBeforeTestConfirmation,
		setShowsSaveBeforeTestConfirmation,
		sendTest,
		testNotification,
		saveAndDismiss: () => void save(true),
		revertChanges
	};
}

export type NotificationProviderFormModel = ReturnType<typeof useNotificationProviderForm>;

export const secretPlaceholder = (model: NotificationProviderFormModel) =>
	model.isNew ? 'Required' : 'Keep current value';

export const discordWebhookPlaceholder = (model: NotificationProviderFormModel) =>
	keepsDiscordWebhook(model.state, model.storedCredential) ? 'Keep current value' : 'Required';
