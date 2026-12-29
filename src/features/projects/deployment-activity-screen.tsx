import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { UpdaterRunActivity } from '@/features/updates/updater-run';
import { useOperationStore, type TrackedOperation } from '@/stores/operation-store';
import { colors } from '@/theme/colors';
import { consolePalette } from '@/ui/components/install-stream.types';
import { InstallStreamSheet } from '@/ui/components/install-stream-sheet';

import { DeploymentProgressSheet } from './deployment-progress-sheet';

function sheetKind(operation: TrackedOperation | undefined) {
	if (operation?.kind === 'updaterRun') return 'updater';
	if (operation?.kind === 'projectDeployment' && operation.projectKind !== 'build')
		return 'services';
	return 'stream';
}

function StreamActivity({ onHide }: { onHide: () => void }) {
	const operation = useOperationStore((s) => s.operation);
	if (!operation) return null;
	return (
		<InstallStreamSheet
			operation={operation}
			onCancel={() => useOperationStore.getState().cancel()}
			onDone={() => useOperationStore.getState().acknowledge()}
			onHide={onHide}
			onRetry={
				operation.status.kind === 'failure'
					? () => {
							useOperationStore.getState().retry();
						}
					: undefined
			}
		/>
	);
}

export function DeploymentActivityScreen() {
	const router = useRouter();
	const kind = useOperationStore((s) => sheetKind(s.operation));
	const title = useOperationStore((s) => s.operation?.title ?? '');
	const environmentID = useOperationStore((s) => s.operation?.envID);

	useEffect(() => {
		useOperationStore.getState().setSheetPresented(true);
		return () => useOperationStore.getState().setSheetPresented(false);
	}, []);

	const hide = () => {
		if (router.canGoBack()) router.back();
	};

	if (kind === 'updater' && environmentID !== undefined) {
		return (
			<View style={{ flex: 1 }}>
				<Stack.Screen options={{ title, headerShown: false }} />
				<UpdaterRunActivity environmentID={environmentID} onDismiss={hide} />
			</View>
		);
	}

	return (
		<View
			style={{
				flex: 1,
				backgroundColor:
					kind === 'services' ? colors.systemGroupedBackground : consolePalette.background
			}}
		>
			<Stack.Screen options={{ title, headerShown: Platform.OS === 'android' }} />
			{kind === 'services' ? (
				<DeploymentProgressSheet onHide={hide} />
			) : (
				<StreamActivity onHide={hide} />
			)}
		</View>
	);
}
