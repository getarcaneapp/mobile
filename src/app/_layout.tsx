import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { AppLock } from '@/core/app-lock/app-lock-store';
import { Keys, useStoredString } from '@/core/storage';
import { startEnvironmentChangeWatcher } from '@/core/environment-change-watcher';
import { startListPrefetch } from '@/core/list-prefetch';
import { startQuickActions } from '@/core/quick-actions';
import { startShortcutPublisher } from '@/core/shortcuts/shortcut-publisher';
import { startPodmanStatusWatcher } from '@/core/podman-status-watcher';
import { startWidgetPublisher } from '@/core/widgets/widget-publisher';
import { sheetScreenLayout } from '@/features/navigation/sheet-screen-layout';
import { useClientManager } from '@/stores/client-manager';
import { useLaunchSplash } from '@/stores/launch-splash-store';
import { usePushNotificationCoordinator } from '@/stores/push-notification-coordinator';
import { useAccentColor } from '@/theme/accent';
import { applyStoredColorScheme } from '@/theme/color-scheme';
import { useAppearanceRemountKey } from '@/theme/use-appearance-remount';
import { AppLockOverlay } from '@/ui/components/app-lock-overlay';
import { ArcaneLaunchSplash } from '@/ui/components/arcane-launch-splash';
import { DeleteConfirmationHost } from '@/ui/components/delete-confirmation';
import { ToastHost } from '@/ui/toast';

void SplashScreen.preventAutoHideAsync();
applyStoredColorScheme();

export default function RootLayout() {
	const scheme = useColorScheme();
	const accent = useAccentColor();
	const [accentColorHex] = useStoredString(Keys.accentColorHex, '');
	const authState = useClientManager((s) => s.authState);
	const showsLaunchSplash = useLaunchSplash((s) => s.isPresented);
	const dismissLaunchSplash = useLaunchSplash((s) => s.dismiss);
	const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
	const appearanceKey = useAppearanceRemountKey();

	useEffect(() => {
		void useClientManager.getState().checkExistingAuth();
	}, []);

	useEffect(() => usePushNotificationCoordinator.getState().observeDeviceToken(), []);

	useEffect(() => AppLock.start(), []);
	useEffect(() => startWidgetPublisher(), []);
	useEffect(() => startQuickActions(), []);
	useEffect(() => startShortcutPublisher(), []);
	useEffect(() => startEnvironmentChangeWatcher(), []);
	useEffect(() => startPodmanStatusWatcher(), []);
	useEffect(() => startListPrefetch(), []);

	useEffect(() => {
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') void useClientManager.getState().retryConnectionBootstrapIfNeeded();
		});
		return () => subscription.remove();
	}, []);

	useEffect(() => {
		if (showsLaunchSplash || authState !== 'authenticating') void SplashScreen.hideAsync();
	}, [authState, showsLaunchSplash]);

	return (
		<GestureHandlerRootView style={{ flex: 1 }}>
			<KeyboardProvider>
				<ThemeProvider
					key={appearanceKey}
					value={{ ...base, colors: { ...base.colors, primary: accent } }}
				>
					<Stack
						screenOptions={{ headerShown: false, animation: 'fade' }}
						screenLayout={sheetScreenLayout}
					>
						<Stack.Screen name="index" />
						<Stack.Protected guard={authState === 'authenticated'}>
							<Stack.Screen name="(tabs)" />
							<Stack.Screen
								name="whats-new"
								options={{
									presentation: 'formSheet',
									contentStyle:
										Platform.OS === 'ios' ? { backgroundColor: 'transparent' } : undefined,
									sheetAllowedDetents: [1],
									sheetGrabberVisible: false,
									animation: Platform.OS === 'ios' ? 'default' : 'slide_from_bottom'
								}}
							/>
						</Stack.Protected>
						<Stack.Protected guard={authState === 'passwordChange'}>
							<Stack.Screen name="change-password" options={{ gestureEnabled: false }} />
						</Stack.Protected>
						<Stack.Protected
							guard={authState !== 'authenticated' && authState !== 'passwordChange'}
						>
							<Stack.Screen name="login" />
							<Stack.Screen
								name="connection-profiles"
								options={{
									presentation: 'formSheet',
									contentStyle:
										Platform.OS === 'ios' ? { backgroundColor: 'transparent' } : undefined,
									sheetAllowedDetents: [0.5, 1],
									sheetGrabberVisible: true,
									animation: Platform.OS === 'ios' ? 'default' : 'slide_from_bottom'
								}}
							/>
							<Stack.Screen
								name="connection-profile-editor"
								options={{
									presentation: 'formSheet',
									contentStyle:
										Platform.OS === 'ios' ? { backgroundColor: 'transparent' } : undefined,
									sheetAllowedDetents: [0.5, 1],
									sheetGrabberVisible: true,
									animation: Platform.OS === 'ios' ? 'default' : 'slide_from_bottom'
								}}
							/>
						</Stack.Protected>
					</Stack>
					<StatusBar style="auto" />
					<DeleteConfirmationHost />
					<ToastHost reservesTabBarSpace={authState === 'authenticated'} />
					{showsLaunchSplash ? (
						<ArcaneLaunchSplash accentColorHex={accentColorHex} onFinished={dismissLaunchSplash} />
					) : null}
					<AppLockOverlay />
				</ThemeProvider>
			</KeyboardProvider>
		</GestureHandlerRootView>
	);
}
