import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { UpdaterRunActivity } from '@/features/updates/updater-run';
import { useOperationStore } from '@/stores/operation-store';
import { consolePalette } from '@/ui/components/install-stream.types';
import { InstallStreamSheet } from '@/ui/components/install-stream-sheet';

export function DeploymentActivityScreen() {
	const router = useRouter();
	const operation = useOperationStore((s) => s.operation);

	useEffect(() => {
		useOperationStore.getState().setSheetPresented(true);
		return () => useOperationStore.getState().setSheetPresented(false);
	}, []);

	const hide = () => {
		if (router.canGoBack()) router.back();
	};

	if (operation?.kind === 'updaterRun') {
		return (
			<View style={{ flex: 1 }}>
				<Stack.Screen options={{ title: operation.title, headerShown: false }} />
				<UpdaterRunActivity environmentID={operation.envID} onDismiss={hide} />
			</View>
		);
	}

	return (
		<View style={{ flex: 1, backgroundColor: consolePalette.background }}>
			<Stack.Screen
				options={{ title: operation?.title ?? '', headerShown: Platform.OS === 'android' }}
			/>
			{operation ? (
				<InstallStreamSheet
					operation={operation}
					onCancel={() => useOperationStore.getState().cancel()}
					onDone={() => useOperationStore.getState().acknowledge()}
					onHide={hide}
					onRetry={
						operation.status.kind === 'failure'
							? () => {
									useOperationStore.getState().retry();
								}
							: undefined
					}
				/>
			) : null}
		</View>
	);
}
