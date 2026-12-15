import { Host } from '@/ui/host';
import { Button, HStack, List, Section, Spacer, Text, Toggle } from '@expo/ui/swift-ui';
import { foregroundStyle, listStyle } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { colors } from '@/theme/colors';
import { DisclosureChevron } from '@/ui/settings-row';

import { PreviewFeaturesCopy, usePreviewFeatures } from './use-preview-features';

function LinkRow({ title, onPress }: { title: string; onPress: () => void }) {
	return (
		<Button onPress={onPress}>
			<HStack>
				<Text modifiers={[foregroundStyle(colors.label)]}>{title}</Text>
				<Spacer />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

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
					{model.usesV3Defaults ? (
						<Section>
							<LinkRow title="Edit Dashboard" onPress={model.openDashboardEditor} />
							<LinkRow title="Agent Colors" onPress={model.openEnvironmentColors} />
						</Section>
					) : (
						<>
							<Section footer={<Text>{PreviewFeaturesCopy.dashboardFooter}</Text>}>
								<Toggle
									label="Refreshed Dashboard"
									isOn={model.refreshedDashboardPreview}
									onIsOnChange={model.setRefreshedDashboardPreview}
								/>
								<Button label="Replay Walkthrough" onPress={model.showDashboardIntroduction} />
								{model.refreshedDashboardPreview ? (
									<LinkRow title="Edit Dashboard" onPress={model.openDashboardEditor} />
								) : null}
							</Section>
							<Section footer={<Text>{PreviewFeaturesCopy.allEnvironmentsFooter}</Text>}>
								<Toggle
									label="All Agents"
									isOn={model.allEnvironmentsPreview}
									onIsOnChange={model.setAllEnvironmentsPreview}
								/>
								<Button label="Replay Walkthrough" onPress={model.showIntroduction} />
								<LinkRow title="Agent Colors" onPress={model.openEnvironmentColors} />
							</Section>
						</>
					)}
				</List>
			</Host>
		</>
	);
}
