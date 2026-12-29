import { Host } from '@/ui/host';
import {
	Button,
	Form,
	HStack,
	Picker,
	RNHostView,
	Section,
	Spacer,
	Text,
	Toggle,
	ZStack
} from '@expo/ui/swift-ui';
import { foregroundStyle, frame, pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { useColorScheme } from 'react-native';

import { ColorSchemeOptions, colorSchemeModeFrom } from '@/theme/color-scheme';
import { colors, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { AccentColorMenu } from '@/ui/components/accent-color-menu';
import { selectedAccentOption } from '@/ui/components/accent-color-menu.types';
import { DisclosureChevron, SettingsRow } from '@/ui/settings-row';

import { AppearanceCopy, useAppearanceSettings } from './use-appearance-settings';

export function AppearanceSettingsScreen() {
	const model = useAppearanceSettings();
	useColorScheme();
	const selectedOption = selectedAccentOption(model.accentPickerSelection);
	return (
		<>
			<Stack.Screen options={{ title: 'Appearance', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<Form>
					<Section>
						<HStack spacing={12}>
							<SettingsRow
								title="Accent Color"
								systemImage="paintpalette.fill"
								color={selectedOption ? systemColors[selectedOption.id] : model.selectedAccentColor}
							/>
							<Spacer />
							<AccentColorMenu
								selection={model.accentPickerSelection}
								onSelectionChange={model.setAccentColorHex}
							/>
						</HStack>
						<Picker<string>
							label={
								<SettingsRow
									title="Theme"
									systemImage="circle.lefthalf.filled"
									color={systemColors.gray}
								/>
							}
							selection={model.colorSchemeMode}
							onSelectionChange={(value) => model.setColorSchemeMode(colorSchemeModeFrom(value))}
							modifiers={[pickerStyle('menu'), tint(colors.secondaryLabel)]}
						>
							{ColorSchemeOptions.map((option) => (
								<Text key={option.value} modifiers={[tag(option.value)]}>
									{option.title}
								</Text>
							))}
						</Picker>
						<Button onPress={model.openEnvironmentColors}>
							<HStack>
								<SettingsRow
									title="Agent Colors"
									systemImage="server.rack"
									color={systemColors.teal}
								/>
								<Spacer />
								<DisclosureChevron />
							</HStack>
						</Button>
					</Section>

					<Section header={<Text>Motion</Text>}>
						<Toggle
							isOn={model.launchAnimationEnabled}
							onIsOnChange={model.setLaunchAnimationEnabled}
						>
							<SettingsRow
								title="Launch Animation"
								systemImage="sparkles"
								color={systemColors.purple}
							/>
						</Toggle>
					</Section>

					<Section
						header={<Text>Tab Bar</Text>}
						footer={<Text>{AppearanceCopy.tabBarFooter}</Text>}
					>
						<Button onPress={model.openEditTabs}>
							<HStack>
								<SettingsRow
									title="Edit Tabs"
									systemImage="rectangle.3.group.fill"
									color={systemColors.indigo}
								/>
								<Spacer />
								<DisclosureChevron />
							</HStack>
						</Button>
						<Toggle isOn={model.showTabLabels} onIsOnChange={model.setShowTabLabels}>
							<SettingsRow
								title="Show Tab Labels"
								systemImage="character.cursor.ibeam"
								color={systemColors.blue}
							/>
						</Toggle>
					</Section>

					{model.supportsAlternateIcons ? (
						<Section header={<Text>Icon</Text>}>
							<Button onPress={model.openAppIcon}>
								<HStack spacing={12}>
									<ZStack modifiers={[frame({ width: 32, height: 32 })]}>
										<RNHostView matchContents>
											<Image
												source={model.currentIconPreview}
												contentFit="contain"
												style={{
													width: 32,
													height: 32,
													borderRadius: Radius.small,
													borderCurve: 'continuous'
												}}
											/>
										</RNHostView>
									</ZStack>
									<Text modifiers={[foregroundStyle(colors.label)]}>App Icon</Text>
									<Spacer />
									<DisclosureChevron />
								</HStack>
							</Button>
						</Section>
					) : null}

					<Section>
						<Button
							label="Reset to Default"
							onPress={model.resetAccentColor}
							modifiers={[foregroundStyle(systemColors.red)]}
						/>
					</Section>
				</Form>
			</Host>
		</>
	);
}
