import { useState } from 'react';
import { startLiveActivityTest } from '@/core/live-activity-test';
import { showToast, Toasts } from '@/ui/toast';
import { Host } from '@/ui/host';
import {
	Button,
	DisclosureGroup,
	HStack,
	LabeledContent,
	Link,
	List,
	Picker,
	Section,
	Spacer,
	Text,
	Toggle,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityLabel,
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	frame,
	listStyle,
	monospacedDigit,
	padding,
	pickerStyle,
	shapes,
	tint,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { advancedFeaturesDescription, advancedFeaturesTitle } from '@/core/advanced-tabs';
import { Stack } from 'expo-router';

import { AppLockGrace } from '@/core/app-lock/app-lock-policy';
import { LiveStatsLimit } from '@/stores/dashboard-stream-logic';
import { colors, systemColors } from '@/theme/colors';
import { DisclosureChevron, SettingsRow } from '@/ui/settings-row';

import { SettingsExternalRow } from '../shared/settings-external-row';
import { useSettingsNavigation } from '../shared/settings-routes';
import { AppSettingsRoutes } from './app-settings-routes';
import { supportLinks, useAppSettings, type AppSettingsModel } from './use-app-settings';

export function AppSettingsScreen() {
	const model = useAppSettings();
	return (
		<>
			<Stack.Screen options={{ title: 'App Settings', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped')]}>
					<GeneralSection model={model} />
					<SecuritySection model={model} />
					<AdvancedSection model={model} />
					<DashboardSection model={model} />
					<NotificationsSection model={model} />
					<LiveActivitiesSection model={model} />
					<SupportSection />
					<StorageSection model={model} />
				</List>
			</Host>
		</>
	);
}

function GeneralSection({ model }: { model: AppSettingsModel }) {
	const navigation = useSettingsNavigation();
	return (
		<Section title="General">
			<Button onPress={() => navigation.push(AppSettingsRoutes.appearance)}>
				<HStack>
					<SettingsRow title="Appearance" systemImage="paintbrush.fill" color={systemColors.pink} />
					<Spacer />
					<DisclosureChevron />
				</HStack>
			</Button>
			<Button onPress={() => navigation.push('preview-features')}>
				<HStack>
					<SettingsRow
						title="Preview Features"
						systemImage="flask.fill"
						color={systemColors.purple}
					/>
					<Spacer />
					<DisclosureChevron />
				</HStack>
			</Button>
			<Toggle isOn={model.rememberLastTab} onIsOnChange={model.setRememberLastTab}>
				<SettingsRow
					title="Remember Last Tab"
					systemImage="arrow.uturn.backward.square"
					color={systemColors.indigo}
				/>
			</Toggle>
		</Section>
	);
}

function SecuritySection({ model }: { model: AppSettingsModel }) {
	return (
		<Section title="Security">
			<Toggle isOn={model.appLockEnabled} onIsOnChange={model.setAppLockEnabled}>
				<SettingsRow
					title={model.appLockTitle}
					systemImage="lock.fill"
					color={systemColors.green}
				/>
			</Toggle>
			{model.appLockEnabled ? (
				<Picker<number>
					label={<SettingsRow title="Lock" systemImage="timer" color={systemColors.gray} />}
					selection={model.appLockGrace}
					onSelectionChange={model.setAppLockGrace}
					modifiers={[pickerStyle('menu'), tint(colors.secondaryLabel)]}
				>
					{AppLockGrace.choices.map((choice) => (
						<Text key={choice} modifiers={[tag(choice)]}>
							{AppLockGrace.title(choice)}
						</Text>
					))}
				</Picker>
			) : null}
		</Section>
	);
}

function AdvancedSection({ model }: { model: AppSettingsModel }) {
	return (
		<Section footer={<Text>{advancedFeaturesDescription}</Text>}>
			<Toggle isOn={model.advancedFeatures} onIsOnChange={model.setAdvancedFeatures}>
				<SettingsRow
					title={advancedFeaturesTitle}
					systemImage="slider.horizontal.3"
					color={systemColors.gray}
				/>
			</Toggle>
		</Section>
	);
}

function DashboardSection({ model }: { model: AppSettingsModel }) {
	return (
		<Section
			header={<Text>Dashboard</Text>}
			footer={
				<Text>
					How many agents stream live CPU, memory, and disk on the dashboard. Each keeps a
					connection open, using more data and battery.
				</Text>
			}
		>
			<Picker<number>
				label={
					<SettingsRow
						title="Live Stats Agents"
						systemImage="waveform.path.ecg"
						color={systemColors.green}
					/>
				}
				selection={model.liveStatsLimit}
				onSelectionChange={model.setLiveStatsLimit}
				modifiers={[pickerStyle('menu'), tint(colors.secondaryLabel)]}
			>
				{LiveStatsLimit.choices.map((choice) => (
					<Text key={choice} modifiers={[tag(choice)]}>
						{LiveStatsLimit.title(choice)}
					</Text>
				))}
			</Picker>
		</Section>
	);
}

async function testLiveActivity() {
	try {
		if (await startLiveActivityTest())
			showToast(Toasts.success('Go to the Home Screen or lock your phone within 30 seconds.'));
	} catch (error) {
		showToast(
			Toasts.error(error instanceof Error ? error.message : 'Couldn’t start the Live Activity.')
		);
	}
}

function NotificationsSection({ model }: { model: AppSettingsModel }) {
	if (!model.showsPushToggle) return null;
	return (
		<Section
			header={<Text>Notifications</Text>}
			footer={model.pushFooter ? <Text>{model.pushFooter}</Text> : undefined}
		>
			<Toggle
				isOn={model.pushEnabled}
				onIsOnChange={model.setPushEnabled}
				modifiers={[disabled(model.pushToggleDisabled)]}
			>
				<SettingsRow
					title="Push Notifications"
					systemImage="iphone.radiowaves.left.and.right"
					color={systemColors.blue}
				/>
			</Toggle>
		</Section>
	);
}

const registrationLabels = {
	waiting: 'Waiting for iOS',
	registering: 'Sending…',
	registered: 'Accepted by relay',
	failed: 'Upload failed'
};

function LiveActivitiesSection({ model }: { model: AppSettingsModel }) {
	const [expanded, setExpanded] = useState(false);
	const permission =
		model.liveActivitiesEnabled === undefined
			? 'Unavailable'
			: model.liveActivitiesEnabled
				? 'Allowed'
				: 'Disabled';
	return (
		<Section
			header={<Text>Live Activities</Text>}
			footer={model.liveActivitiesFooter ? <Text>{model.liveActivitiesFooter}</Text> : undefined}
		>
			<Toggle isOn={model.showLiveActivities} onIsOnChange={model.setShowLiveActivities}>
				<SettingsRow
					title="Show on Lock Screen"
					systemImage="waveform.path.ecg"
					color={systemColors.green}
				/>
			</Toggle>
			{model.showLiveActivities && model.liveActivitiesEnabled ? (
				<Button onPress={() => void testLiveActivity()}>
					<SettingsRow
						title="Test on This Device"
						systemImage="play.circle.fill"
						color={systemColors.blue}
					/>
				</Button>
			) : null}
			{model.showLiveActivities ? (
				<DisclosureGroup isExpanded={expanded} onIsExpandedChange={setExpanded}>
					<DisclosureGroup.Label>
						<SettingsRow
							title="Connection Details"
							systemImage="info.circle.fill"
							color={systemColors.gray}
						/>
					</DisclosureGroup.Label>
					<LabeledContent label="iOS Permission">
						<Text>{permission}</Text>
					</LabeledContent>
					{model.showsPushToggle ? (
						<LabeledContent label="Push-to-Start Token">
							<Text>
								{model.pairingChanged
									? 'Pairing changed'
									: model.liveRegistration
										? registrationLabels[model.liveRegistration]
										: 'Inactive'}
							</Text>
						</LabeledContent>
					) : null}
					{model.liveChannelRef ? (
						<LabeledContent label="Channel">
							<Text modifiers={[monospacedDigit()]}>{model.liveChannelRef}</Text>
						</LabeledContent>
					) : null}
					{model.liveRecipientRef ? (
						<LabeledContent label="Recipient">
							<Text modifiers={[monospacedDigit()]}>{model.liveRecipientRef}</Text>
						</LabeledContent>
					) : null}
					{model.liveRegistration && !model.pairingChanged ? (
						<Button
							label="Retry Registration"
							onPress={model.retryLiveActivityRegistration}
							modifiers={[disabled(model.retryRegistrationDisabled)]}
						/>
					) : null}
				</DisclosureGroup>
			) : null}
		</Section>
	);
}

function SupportSection() {
	return (
		<Section title="Support">
			{supportLinks.map((link) => (
				<Link key={link.url} destination={link.url}>
					<SettingsExternalRow
						title={link.title}
						systemImage={link.systemImage}
						color={systemColors[link.color]}
					/>
				</Link>
			))}
		</Section>
	);
}

function StorageSection({ model }: { model: AppSettingsModel }) {
	return (
		<Section
			header={<Text>Storage</Text>}
			footer={
				<VStack alignment="leading" spacing={20}>
					<Text>Cached images are re-fetched as needed.</Text>
					<VersionFooter model={model} />
				</VStack>
			}
		>
			<Button role="destructive" onPress={model.clearCache}>
				<HStack>
					<SettingsRow
						title="Clear Cache"
						systemImage="trash"
						color={systemColors.red}
						titleColor={systemColors.red}
					/>
					<Spacer />
					<Text
						modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.secondaryLabel)]}
					>
						{model.cacheSizeText}
					</Text>
				</HStack>
			</Button>
		</Section>
	);
}

function VersionFooter({ model }: { model: AppSettingsModel }) {
	const { appVersionString, appBuildString } = model;
	return (
		<Button
			onPress={model.copyVersion}
			modifiers={[
				buttonStyle('plain'),
				accessibilityLabel(`Copy version ${appVersionString}, build ${appBuildString}`)
			]}
		>
			<VStack
				spacing={2}
				modifiers={[
					font({ textStyle: 'caption2' }),
					foregroundStyle({ type: 'hierarchical', style: 'tertiary' }),
					frame({ maxWidth: Infinity }),
					padding({ top: 12 }),
					contentShape(shapes.rectangle())
				]}
			>
				<Text modifiers={[font({ textStyle: 'caption2', weight: 'medium' })]}>Arcane Mobile</Text>
				<Text
					modifiers={[monospacedDigit()]}
				>{`Version ${appVersionString} (${appBuildString})`}</Text>
			</VStack>
		</Button>
	);
}
