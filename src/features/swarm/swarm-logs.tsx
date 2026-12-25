import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';
import { useRef } from 'react';
import { Platform, View } from 'react-native';

import { boundedSwarmServiceLogs } from '@/core/networking/bounded-streams';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';
import { LogViewerStore, type LogStreamFactory } from '@/stores/log-viewer-store';
import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';

import { AndroidToolbar } from '@/features/containers/android-toolbar';
import { LogConsole, type LogConsoleHandle } from '@/features/containers/log-console';
import {
	useLogOptionsMenuItems,
	useLogOptionsToolbarMenu
} from '@/features/containers/log-options-toolbar';
import { withoutReplayedLines } from '@/features/containers/log-replay';
import { LogStatusBar } from '@/features/containers/log-status-bar';
import {
	useLogStore,
	useLogViewer,
	usePausesLogsInBackground
} from '@/features/containers/use-log-viewer';
import { routePayloads, useTabRouter } from '@/features/networks/tab-routes';

const replayedTail = 200;

function serviceLogStore(environmentID: EnvironmentID, serviceID: string) {
	const makeStream: LogStreamFactory = (signal) => {
		const client = useClientManager.getState().client;
		return client
			? boundedSwarmServiceLogs(
					client,
					{ envID: environmentID, serviceID, timestamps: true },
					signal
				)
			: undefined;
	};
	return new LogViewerStore(withoutReplayedLines(makeStream, replayedTail));
}

export function EmbeddedServiceLogs({
	environmentID,
	serviceID,
	title
}: {
	environmentID: EnvironmentID;
	serviceID: string;
	title: string;
}) {
	const nav = useTabRouter();
	const store = useLogStore(() => serviceLogStore(environmentID, serviceID));
	const model = useLogViewer(store, title, 'owner');
	usePausesLogsInBackground(store);
	const consoleRef = useRef<LogConsoleHandle>(null);
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemBackground }}>
			<LogStatusBar
				model={model}
				embedded
				onExpand={() =>
					nav.push(`swarm-service/${encodeURIComponent(serviceID)}/logs`, {
						envID: environmentID,
						title,
						store: routePayloads.put(store)
					})
				}
				onJumpToLatest={() => consoleRef.current?.jumpToLatest()}
			/>
			<View style={{ height: 0.5, backgroundColor: colors.separator }} />
			<LogConsole ref={consoleRef} model={model} />
		</View>
	);
}

export function SwarmServiceLogsScreen() {
	const router = useRouter();
	const accent = useAccentColor();
	const {
		id = '',
		envID = '0',
		title = '',
		store: storeToken
	} = useLocalSearchParams<{ id?: string; envID?: string; title?: string; store?: string }>();
	const store = useLogStore(() => serviceLogStore(envID, id), storeToken);
	const model = useLogViewer(store, title, storeToken ? 'borrowed' : 'owner');
	usePausesLogsInBackground(store);
	const optionsMenuItems = useLogOptionsMenuItems(model);
	const optionsToolbarMenu = useLogOptionsToolbarMenu(model);
	const consoleRef = useRef<LogConsoleHandle>(null);
	return (
		<>
			<Stack.Screen options={{ title }} />
			{Platform.OS === 'android' ? (
				<>
					<AndroidToolbar
						placement="left"
						items={[
							{
								kind: 'button',
								id: 'done',
								icon: 'xmark',
								label: 'Done',
								onPress: () => router.back()
							}
						]}
					/>
					<AndroidToolbar
						items={[
							{
								kind: 'menu',
								id: 'options',
								icon: 'ellipsis.circle',
								label: 'Log options',
								items: optionsMenuItems
							}
						]}
					/>
				</>
			) : (
				<>
					<AppToolbar placement="left" tintColor={accent}>
						<Stack.Toolbar.Button onPress={() => router.back()}>Done</Stack.Toolbar.Button>
					</AppToolbar>
					<AppToolbar placement="right" tintColor={accent}>
						{optionsToolbarMenu}
					</AppToolbar>
				</>
			)}
			<View style={{ flex: 1, backgroundColor: colors.systemBackground }}>
				<LogStatusBar
					model={model}
					embedded={false}
					onJumpToLatest={() => consoleRef.current?.jumpToLatest()}
				/>
				<View style={{ height: 0.5, backgroundColor: colors.separator }} />
				<LogConsole ref={consoleRef} model={model} />
			</View>
		</>
	);
}
