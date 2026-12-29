import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import {
	Button,
	Divider,
	HStack,
	Label,
	List,
	Picker,
	RNHostView,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	background,
	buttonStyle,
	contentShape,
	fixedSize,
	font,
	foregroundStyle,
	frame,
	listRowBackground,
	listRowInsets,
	listRowSeparator,
	listSectionSpacing,
	listStyle,
	monospacedDigit,
	padding,
	pickerStyle,
	refreshable,
	shapes,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { useIsDark } from '@/ui/components/accessibility';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { ErrorBanner } from '@/ui/components/error-banner';
import { ResourceStatusBadge } from '@/ui/components/resource-status-badge';
import { ScrollableTabBar } from '@/ui/components/scrollable-tab-bar';
import { SettingsSectionsView, AgentScopeRow } from '@/ui/components/settings-form';
import { SaveToolbar } from '@/features/settings/shared/save-toolbar';
import {
	environmentSecuritySectionCases,
	environmentSecuritySections,
	type EnvironmentSecuritySection,
	type SettingsSectionDef
} from '@/ui/components/settings-form.types';
import { DisclosureChevron } from '@/ui/settings-row';

import { HostMetricsSummary } from '@/features/metrics/host-metrics-summary';

import { EnvironmentConnectionView } from './environment-connection-view';
import {
	dockerInfoGroups,
	headerStatus,
	systemInfoGroups,
	type InfoGroup
} from './environment-detail-model';
import { useEnvironmentDetail, type EnvironmentDetailModel } from './use-environment-detail';

const tertiaryFill = { light: '#7676801F', dark: '#7676803D' } as const;

const flatRowModifiers = [
	listRowBackground('#00000000'),
	listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
	listRowSeparator('hidden')
];

function FlatRow({ children }: { children: ReactNode }) {
	return (
		<Section>
			<VStack alignment="leading" spacing={12} modifiers={flatRowModifiers}>
				{children}
			</VStack>
		</Section>
	);
}

function LoadingRow({ label }: { label: string }) {
	return (
		<VStack modifiers={[frame({ maxWidth: Infinity }), padding({ top: 40 })]}>
			<ArcaneLoadingViewSwiftUI label={label} fillsWidth />
		</VStack>
	);
}

function InfoGroupView({ group }: { group: InfoGroup }) {
	return (
		<VStack alignment="leading" spacing={10}>
			<Text modifiers={[font({ textStyle: 'headline' }), padding({ leading: 4 })]}>
				{group.title}
			</Text>
			<VStack spacing={0}>
				{group.rows.map((row) => (
					<VStack key={`${row.label}:${row.value}`} spacing={0}>
						<HStack modifiers={[font({ textStyle: 'subheadline' }), padding({ all: 12 })]}>
							<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
								{row.label}
							</Text>
							<Spacer />
							<Text
								modifiers={[monospacedDigit(), fixedSize({ horizontal: false, vertical: true })]}
							>
								{row.value}
							</Text>
						</HStack>
						<Divider modifiers={[padding({ leading: 12 })]} />
					</VStack>
				))}
			</VStack>
		</VStack>
	);
}

function HeaderCard({ model }: { model: EnvironmentDetailModel }) {
	const accent = useAccentColor();
	const isDark = useIsDark();
	return (
		<HStack spacing={14} modifiers={[padding({ vertical: 12 })]}>
			<Image
				systemName="server.rack"
				modifiers={[
					font({ textStyle: 'title2' }),
					foregroundStyle(accent),
					frame({ width: 48, height: 48 }),
					background(tertiaryFill[isDark ? 'dark' : 'light'], shapes.circle())
				]}
			/>
			<VStack alignment="leading" spacing={3}>
				<Text modifiers={[font({ textStyle: 'headline' })]}>{model.title}</Text>
				{model.versionInfo ? (
					<Text
						modifiers={[
							font({ textStyle: 'caption', design: 'monospaced' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' })
						]}
					>
						{`Arcane ${model.versionInfo.displayVersion}`}
					</Text>
				) : (
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' })
						]}
					>
						{model.versionError === undefined ? 'Checking version…' : 'Version unavailable'}
					</Text>
				)}
			</VStack>
			<Spacer />
			<ResourceStatusBadge
				status={headerStatus(model.environment, model.environmentError)}
				usesCardStyle
			/>
		</HStack>
	);
}

function NavigationRow({
	title,
	systemImage,
	summary,
	onPress
}: {
	title: string;
	systemImage: string;
	summary?: string;
	onPress: () => void;
}) {
	return (
		<Button onPress={onPress} modifiers={[buttonStyle('plain'), contentShape(shapes.rectangle())]}>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<VStack alignment="leading" spacing={3}>
					<Label title={title} systemImage={systemImage as SFSymbol} />
					{summary ? (
						<Text
							modifiers={[
								font({ textStyle: 'caption' }),
								foregroundStyle({ type: 'hierarchical', style: 'secondary' })
							]}
						>
							{summary}
						</Text>
					) : null}
				</VStack>
				<Spacer />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

function SettingsContent({
	model,
	sections
}: {
	model: EnvironmentDetailModel;
	sections: SettingsSectionDef[];
}) {
	if (model.draftHasLoaded) {
		return (
			<>
				<AgentScopeRow draft={model.draft} />
				<SettingsSectionsView
					sections={sections}
					draft={model.draft}
					draftToken={model.draftToken}
					disabled={!model.canEditSettings || model.draftIsLoading || model.isSaving}
				/>
			</>
		);
	}
	return (
		<FlatRow>
			{model.draftError !== undefined ? (
				<ErrorBanner message={model.draftError} severity="warning" />
			) : (
				<LoadingRow label="Loading settings…" />
			)}
		</FlatRow>
	);
}

function TabContent({ model }: { model: EnvironmentDetailModel }) {
	switch (model.selectedTab) {
		case 'Info':
			return (
				<FlatRow>
					<HostMetricsSummary environmentID={model.environmentID} onOpen={model.openMetrics} />
					{model.dockerInfo ? (
						<VStack alignment="leading" spacing={12}>
							{[
								...systemInfoGroups(model.dockerInfo, model.versionInfo),
								...dockerInfoGroups(model.dockerInfo)
							].map((group) => (
								<InfoGroupView key={group.title} group={group} />
							))}
						</VStack>
					) : model.staticError === undefined ? (
						<LoadingRow label="Loading system information…" />
					) : null}
					{model.staticError !== undefined ? (
						<ErrorBanner message={model.staticError} severity="warning" />
					) : null}
					{model.versionError !== undefined ? (
						<ErrorBanner message={model.versionError} severity="warning" />
					) : null}
				</FlatRow>
			);
		case 'Connection':
			return (
				<FlatRow>
					{model.environment ? (
						<EnvironmentConnectionView
							environment={model.environment}
							details={model.details}
							managerURL={model.managerURL}
							isAvailable={model.environmentError === undefined}
						/>
					) : model.isLoading ? (
						<LoadingRow label="Loading connection details…" />
					) : null}
					{model.environmentError !== undefined ? (
						<ErrorBanner message={model.environmentError} severity="warning" />
					) : null}
				</FlatRow>
			);
		case 'Security':
			return (
				<>
					<Section
						modifiers={[
							listRowBackground('#00000000'),
							listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 })
						]}
					>
						<Picker
							label="Security"
							selection={model.securitySection}
							onSelectionChange={(value: EnvironmentSecuritySection) =>
								model.setSecuritySection(value)
							}
							modifiers={[pickerStyle('segmented')]}
						>
							{environmentSecuritySectionCases.map((section) => (
								<Text key={section} modifiers={[tag(section)]}>
									{section}
								</Text>
							))}
						</Picker>
					</Section>
					<SettingsContent
						model={model}
						sections={environmentSecuritySections[model.securitySection]}
					/>
				</>
			);
		case 'Settings':
		case 'Automations':
			if (!model.draftHasLoaded) return <SettingsContent model={model} sections={[]} />;
			return (
				<Section>
					{model.compare.available ? (
						<NavigationRow
							title={model.compare.title}
							systemImage="arrow.left.arrow.right"
							onPress={model.compare.toggle}
						/>
					) : null}
					{model.rows.map((row) => (
						<NavigationRow
							key={row.id}
							title={row.title}
							summary={row.summary}
							systemImage={row.icon}
							onPress={() => model.openCategory(row.id)}
						/>
					))}
					{model.selectedTab === 'Automations' ? (
						<NavigationRow
							title="Schedules"
							systemImage="clock.arrow.2.circlepath"
							onPress={model.openSchedules}
						/>
					) : model.canBuildImages ? (
						<NavigationRow
							title="Build Image"
							systemImage="hammer.fill"
							onPress={model.openBuilds}
						/>
					) : null}
				</Section>
			);
		case 'GitOps':
			return (
				<Section footer={<Text>Projects kept in sync with Git repositories in this agent.</Text>}>
					<NavigationRow
						title="GitOps Syncs"
						systemImage="arrow.triangle.merge"
						onPress={model.openGitOps}
					/>
				</Section>
			);
	}
}

export function EnvironmentDetailScreen(props: { id?: string; name?: string }) {
	const params = useLocalSearchParams<{ id: string; name?: string }>();
	const id = props.id ?? params.id ?? '';
	const name = props.name ?? params.name ?? id;
	const model = useEnvironmentDetail(id, name);

	return (
		<>
			<Stack.Screen
				options={{ title: model.title, headerLargeTitleEnabled: false, headerTransparent: false }}
			/>
			<SaveToolbar
				hasChanges={model.hasChanges}
				isSaving={model.isSaving}
				canSave={model.canEditSettings}
				isInteractionDisabled={model.draftIsLoading}
				onSave={model.saveSettings}
			>
				{model.isAdmin || model.hasChanges ? (
					<Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More options">
						{model.isAdmin ? (
							<Stack.Toolbar.MenuAction icon="arrow.up.circle" onPress={model.openUpgrade}>
								Upgrade Arcane
							</Stack.Toolbar.MenuAction>
						) : null}
						{model.hasChanges ? (
							<Stack.Toolbar.MenuAction
								icon="arrow.uturn.backward"
								destructive
								disabled={model.discardDisabled}
								onPress={model.revertSettings}
							>
								Discard Changes
							</Stack.Toolbar.MenuAction>
						) : null}
					</Stack.Toolbar.Menu>
				) : null}
			</SaveToolbar>
			<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
				<Host style={{ flex: 1 }}>
					<FormErrorLayout error={model.settingsError}>
						<List
							modifiers={[
								listStyle('insetGrouped'),
								listSectionSpacing(16),
								refreshable(model.refresh)
							]}
						>
							<Section>
								<VStack spacing={0} modifiers={flatRowModifiers}>
									<HeaderCard model={model} />
									<VStack modifiers={[frame({ height: 54 })]}>
										<RNHostView matchContents={{ vertical: true }}>
											<View style={{ width: '100%' }}>
												<ScrollableTabBar
													selection={model.selectedTab}
													onSelectionChange={model.setSelectedTab}
													options={model.tabOptions}
													accessibilityLabel="Agent detail sections"
												/>
											</View>
										</RNHostView>
									</VStack>
								</VStack>
							</Section>
							<TabContent model={model} />
						</List>
					</FormErrorLayout>
				</Host>
			</View>
		</>
	);
}
