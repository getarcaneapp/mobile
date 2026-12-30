import { Host } from '@/ui/host';
import { Button, List, Section, Text, Toggle } from '@expo/ui/swift-ui';
import { listStyle } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { PreviewFeaturesCopy, usePreviewFeatures } from './use-preview-features';

export function PreviewFeaturesScreen() {
	const model = usePreviewFeatures();
	return (
		<>
			<Stack.Screen options={{ title: 'Preview Features', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped')]}>
					<Section footer={<Text>{PreviewFeaturesCopy.composeFooter}</Text>}>
						<Toggle
							label="Native Compose Editor"
							isOn={model.nativeComposeEditor}
							onIsOnChange={model.setNativeComposeEditor}
						/>
					</Section>
					{model.showsDragToMove ? (
						<Section footer={<Text>{PreviewFeaturesCopy.dragToMoveFooter}</Text>}>
							<Toggle
								label="Drag to Move"
								isOn={model.dragToMove}
								onIsOnChange={model.setDragToMove}
							/>
						</Section>
					) : null}
					{model.usesV3Defaults ? null : (
						<>
							<Section footer={<Text>{PreviewFeaturesCopy.dashboardFooter}</Text>}>
								<Toggle
									label="Refreshed Dashboard"
									isOn={model.refreshedDashboardPreview}
									onIsOnChange={model.setRefreshedDashboardPreview}
								/>
								<Button label="Replay Walkthrough" onPress={model.showDashboardIntroduction} />
							</Section>
							<Section footer={<Text>{PreviewFeaturesCopy.allEnvironmentsFooter}</Text>}>
								<Toggle
									label="All Agents"
									isOn={model.allEnvironmentsPreview}
									onIsOnChange={model.setAllEnvironmentsPreview}
								/>
								<Button label="Replay Walkthrough" onPress={model.showIntroduction} />
							</Section>
						</>
					)}
				</List>
			</Host>
		</>
	);
}
