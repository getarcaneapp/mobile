import * as Application from 'expo-application';
import * as Clipboard from 'expo-clipboard';
import { Directory, Paths } from 'expo-file-system';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { useAdvancedFeatures } from '@/core/advanced-features';
import { AppLockGrace, biometryTitle } from '@/core/app-lock/app-lock-policy';
import { AppLock, useAppLock } from '@/core/app-lock/app-lock-store';
import { AvatarDiskCache } from '@/core/auth/avatar-disk-cache';
import { LiveActivities } from '@/core/live-activities';
import { cancelLiveActivityTest } from '@/core/live-activity-test';
import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { ResponseCache } from '@/core/networking/response-cache';
import { defaults, Keys, storage, useStoredBool, useStoredString } from '@/core/storage';
import { useBusiestContainersStore } from '@/stores/busiest-containers-store';
import { useClientManager } from '@/stores/client-manager';
import { LiveStatsLimit } from '@/stores/dashboard-stream-logic';
import {
	systemNotificationSettingsName,
	usePushNotificationCoordinator
} from '@/stores/push-notification-coordinator';
import { useSystemStatsHistoryStore } from '@/stores/system-stats-history-store';
import { clearImageCache } from '@/ui/components/cached-async-image';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { ArcaneFirebase } from '../../../../modules/arcane-firebase';
import { useSettingsNavigation } from '../shared/settings-routes';
import { ActivityToastScope } from './activity-toast-scope';
import { AppSettingsRoutes } from './app-settings-routes';

export const supportLinks = [
	{ title: 'Documentation', url: 'https://getarcane.app', systemImage: 'globe', color: 'blue' },
	{
		title: 'Report an Issue',
		url: 'https://github.com/getarcaneapp/mobile/issues',
		systemImage: 'exclamationmark.bubble',
		color: 'orange'
	},
	{
		title: 'Join the Discord',
		url: 'https://discord.gg/WyXYpdyV3Z',
		systemImage: 'bubble.left.and.bubble.right.fill',
		color: 'indigo'
	},
	{
		title: 'Privacy Policy',
		url: 'https://getarcane.app/privacy',
		systemImage: 'hand.raised.fill',
		color: 'gray'
	},
	{
		title: 'Buy Me a Coffee',
		url: 'https://buymeacoffee.com/kmendell',
		systemImage: 'cup.and.saucer.fill',
		color: 'orange'
	}
] as const;

function imageCacheDirectory(): Directory {
	return new Directory(
		Paths.cache,
		Platform.OS === 'ios' ? 'com.hackemist.SDImageCache' : 'image_manager_disk_cache'
	);
}

function cacheDiskBytes(): number {
	let images = 0;
	try {
		const directory = imageCacheDirectory();
		images = directory.exists ? (directory.size ?? 0) : 0;
	} catch {
		images = 0;
	}
	return images + AvatarDiskCache.diskBytes();
}

function useLiveStatsLimit(): [number, (value: number) => void] {
	const value = useSyncExternalStore(
		(listener) => storage.subscribe(LiveStatsLimit.preferenceKey, listener),
		() => defaults.getNumber(LiveStatsLimit.preferenceKey) ?? LiveStatsLimit.defaultValue
	);
	return [value, (next) => defaults.set(LiveStatsLimit.preferenceKey, next)];
}

function useAppLockGrace(): [number, (value: number) => void] {
	const value = useSyncExternalStore(
		(listener) => storage.subscribe(Keys.appLockGraceSeconds, listener),
		() => AppLockGrace.from(defaults.getNumber(Keys.appLockGraceSeconds))
	);
	return [value, (next) => defaults.set(Keys.appLockGraceSeconds, next)];
}

async function changeAppLock(enabled: boolean) {
	const changed = await AppLock.setEnabled(enabled);
	if (changed || !enabled) return;
	if ((await AppLock.availability()) === 'noDeviceSecurity')
		showToast(Toasts.error('Set a device passcode to use App Lock.'));
}

type PendingDestructive = 'clearCache';

export function useAppSettings() {
	const [rememberLastTab, setRememberLastTab] = useStoredBool(Keys.rememberLastTab, true);
	const [appLockEnabled] = useStoredBool(Keys.appLockEnabled, false);
	const [appLockGrace, setAppLockGrace] = useAppLockGrace();
	const biometry = useAppLock((s) => s.biometry);
	const [advancedFeatures, setAdvancedFeatures] = useAdvancedFeatures();
	const [liveStatsLimit, storeLiveStatsLimit] = useLiveStatsLimit();
	const [showLiveActivities, storeShowLiveActivities] = useStoredBool(
		Keys.showLiveActivities,
		true
	);
	const setShowLiveActivities = (enabled: boolean) => {
		storeShowLiveActivities(enabled);
		if (!enabled) {
			cancelLiveActivityTest();
			LiveActivities.endLocal();
		}
	};
	const [activityToastScopeRawValue, setActivityToastScopeRawValue] = useStoredString(
		ActivityToastScope.preferenceKey,
		ActivityToastScope.defaultValue
	);
	const [pendingDestructive, setPendingDestructive] = useState<PendingDestructive | undefined>();
	const [cacheSizeBytes, setCacheSizeBytes] = useState(0);

	const supportsMobilePush = useClientManager((s) => s.supportsMobilePush);
	const clientGeneration = useClientManager((s) => s.clientGeneration);
	const origin = useClientManager((s) => s.serverOrigin());
	const pushSupported = usePushNotificationCoordinator((s) => s.isSupported);
	const pushEnabled = usePushNotificationCoordinator((s) => s.isEnabled(origin));
	const pushBusy = usePushNotificationCoordinator((s) => s.isBusy);
	const serverPushEnabled = usePushNotificationCoordinator((s) => s.serverStatus?.enabled);
	const pushDenied = usePushNotificationCoordinator((s) => s.isAuthorizationDenied());
	const firebaseReady = usePushNotificationCoordinator((s) => s.firebaseReady);
	const liveActivityIssue = usePushNotificationCoordinator((s) => s.liveActivityIssue);
	const liveActivitiesEnabled = usePushNotificationCoordinator((s) => s.liveActivitiesEnabled);
	const liveBinding = usePushNotificationCoordinator((s) => s.binding(origin));
	const pairingChanged = usePushNotificationCoordinator((s) => {
		const status = s.serverStatus;
		const binding = s.binding(origin);
		return Boolean(
			binding &&
			status &&
			((status.channelId && status.channelId !== binding.channelId) ||
				status.relayUrl !== s.credentials?.relayURL)
		);
	});
	const liveRegistration = usePushNotificationCoordinator((s) => {
		const binding = s.binding(origin);
		return binding ? s.liveActivityRegistrations[binding.recipientId] : undefined;
	});
	const retryLiveActivityRegistration = usePushNotificationCoordinator(
		(s) => s.retryLiveActivityRegistration
	);
	const navigation = useSettingsNavigation();

	const refreshCacheSize = useCallback(() => setCacheSizeBytes(cacheDiskBytes()), []);

	useEffect(() => {
		refreshCacheSize();
	}, [refreshCacheSize]);

	useEffect(() => {
		const coordinator = usePushNotificationCoordinator.getState();
		void (async () => {
			await coordinator.refreshAuthorizationStatus();
			await coordinator.refreshServerStatus();
		})();
	}, [clientGeneration]);

	const setLiveStatsLimit = (value: number) => {
		storeLiveStatsLimit(value);
		useSystemStatsHistoryStore.getState().applyStreamLimit();
	};

	const activityToastScope = ActivityToastScope.from(activityToastScopeRawValue);
	const showsPushToggle = supportsMobilePush && pushSupported;
	const pushAvailable = serverPushEnabled === true && !pushDenied;
	const showsFirebaseRow = pushSupported && ArcaneFirebase.isLinked;
	const setPushEnabled = (enabled: boolean) => {
		const push = usePushNotificationCoordinator.getState();
		void (enabled ? push.enable() : push.disable());
	};

	const pushFooter = (() => {
		if (!showsPushToggle) return undefined;
		if (!firebaseReady) return 'Enter your Firebase settings to turn on push.';
		if (serverPushEnabled === false) return 'Push is turned off on your Arcane server.';
		if (pushDenied) return `Notifications are off in ${systemNotificationSettingsName}.`;
		return undefined;
	})();
	const scope = ActivityToastScope.subtitle(activityToastScope);
	const notificationsFooter = `Toasts show ${scope.charAt(0).toLowerCase() + scope.slice(1)}.${pushFooter ? ' ' + pushFooter : ''}`;

	const liveActivitiesFooter = (() => {
		if (liveActivityIssue === 'cleanup')
			return 'Couldn’t stop remote Live Activities. Reopen Arcane when you’re online to retry.';
		if (!showLiveActivities) return undefined;
		if (liveActivitiesEnabled === false)
			return 'Allow Live Activities in iOS Settings → Apps → Arcane.';
		if (!showsPushToggle || serverPushEnabled === false)
			return 'Only work started on this device can appear on the Lock Screen.';
		if (pushDenied || !pushEnabled)
			return 'Turn on push notifications to show work started on other devices.';
		if (pairingChanged)
			return 'The server’s push connection changed. Turn Push Notifications off and back on to reconnect.';
		if (liveRegistration === 'waiting')
			return 'Waiting for iOS to provide a token for remote activities.';
		if (liveRegistration === 'failed')
			return 'Open Connection Details to retry registration with the relay.';
		if (liveActivityIssue === 'registration')
			return 'Couldn’t connect Live Activities to the push relay. Regular notifications are unaffected.';
		return undefined;
	})();

	const cacheSizeText = cacheSizeBytes > 0 ? formatFileBytes(cacheSizeBytes) : 'Empty';

	useItemDeleteConfirmation(pendingDestructive, setPendingDestructive, () => ({
		title: 'Clear Cache?',
		message:
			cacheSizeBytes > 0
				? `This will remove ${formatFileBytes(cacheSizeBytes)} of cached images. Everything will be re-fetched as needed.`
				: 'This will clear all cached images.',
		icon: 'trash',
		actions: [
			{
				title: 'Clear Cache',
				action: () => {
					void (async () => {
						await clearImageCache();
						AvatarDiskCache.clear();
						ResponseCache.invalidateAll();
						useBusiestContainersStore.getState().clearCache();
						refreshCacheSize();
						showToast(Toasts.success('Cache cleared'));
					})();
				}
			}
		]
	}));

	const appVersionString = Application.nativeApplicationVersion ?? '1.0';
	const appBuildString = Application.nativeBuildVersion ?? '—';

	const copyVersion = () => {
		void Clipboard.setStringAsync(`${appVersionString} (${appBuildString})`);
		showToast(Toasts.copied('Version copied'));
	};

	return {
		rememberLastTab,
		setRememberLastTab,
		appLockEnabled,
		setAppLockEnabled: (enabled: boolean) => void changeAppLock(enabled),
		appLockTitle: `Require ${biometryTitle(biometry, Platform.OS === 'ios' ? 'ios' : 'android')}`,
		appLockGrace,
		setAppLockGrace,
		advancedFeatures,
		setAdvancedFeatures,
		liveStatsLimit,
		setLiveStatsLimit,
		activityToastScope,
		setActivityToastScope: (scope: ActivityToastScope) => setActivityToastScopeRawValue(scope),
		showsPushToggle,
		pushEnabled,
		setPushEnabled,
		pushToggleDisabled: pushBusy || (!pushEnabled && (!pushAvailable || !firebaseReady)),
		showsFirebaseRow,
		firebaseReady,
		openFirebaseSettings: () => navigation.push(AppSettingsRoutes.firebase),
		notificationsFooter,
		pushFooter,
		liveChannelRef: liveBinding?.channelId?.slice(-8),
		liveRecipientRef: liveBinding?.recipientId?.slice(-8),
		pairingChanged,
		liveActivitiesFooter,
		showLiveActivities,
		setShowLiveActivities,
		liveActivitiesEnabled,
		liveRegistration,
		retryLiveActivityRegistration,
		retryRegistrationDisabled: pushBusy || !liveRegistration || liveRegistration === 'registering',
		cacheSizeText,
		clearCache: () => setPendingDestructive('clearCache'),
		appVersionString,
		appBuildString,
		copyVersion
	};
}

export type AppSettingsModel = ReturnType<typeof useAppSettings>;
