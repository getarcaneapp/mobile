import { Host } from '@/ui/host';
import {
	Button,
	ContentUnavailableView,
	HStack,
	Label,
	List,
	Section,
	Spacer,
	Text
} from '@expo/ui/swift-ui';
import {
	buttonStyle,
	contentShape,
	listRowBackground,
	listStyle,
	refreshable,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useEnvironmentRowColor } from '@/features/containers/hooks';
import { environmentDisplayName } from '@/stores/environments-store';
import { colors } from '@/theme/colors';
import { EnvironmentLoadFailuresSection } from '@/ui/components/environment-label';
import {
	environmentActionIsMenu,
	environmentTitle,
	type ListEnvironment
} from '@/ui/components/environment-label.types';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { ScrollableTabBar } from '@/ui/components/scrollable-tab-bar';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { AppToolbar } from '@/ui/components/toolbar';
import { DisclosureChevron } from '@/ui/settings-row';

import { SecurityOverview } from './security-overview';
import {
	useAllVulnerabilities,
	type AllVulnerabilitiesModel,
	type AllVulnerabilitiesProps,
	type FindingItem
} from './use-all-vulnerabilities';
import { VulnerabilityWithImageRow } from './vulnerability-rows';

function FindingLink({ model, item }: { model: AllVulnerabilitiesModel; item: FindingItem }) {
	const environmentColor = useEnvironmentRowColor(item.environmentID, item.environmentName);
	return (
		<Button onPress={() => model.openFinding(item)} modifiers={[buttonStyle('plain')]}>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<VulnerabilityWithImageRow
					item={item.value}
					environmentName={item.environmentName}
					environmentColor={environmentColor}
				/>
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

function FindingsContent({ model }: { model: AllVulnerabilitiesModel }) {
	const { snapshot, displayedItems } = model;
	return (
		<>
			<EnvironmentLoadFailuresSection
				failures={snapshot.failedEnvironments.map((failure) => ({
					...failure,
					id: failure.environment.id
				}))}
				retry={model.reload}
			/>
			{model.focusedVulnerabilityID !== undefined ? (
				<Section>
					<HStack>
						<Text>{`Showing ${model.focusedVulnerabilityID}`}</Text>
						<Spacer />
						<Button label="Clear" onPress={model.clearFocus} />
					</HStack>
				</Section>
			) : null}
			{model.exportURI !== undefined ? (
				<Section>
					<Button onPress={model.shareExport}>
						<Label title="Share exported CSV" systemImage="square.and.arrow.up" />
					</Button>
				</Section>
			) : null}
			{displayedItems.length > 0 ? (
				<Section title="Findings">
					<List.ForEach data={displayedItems} keyExtractor={stableItemKey} estimatedItemSize={64}>
						{({ item }) => <FindingLink model={model} item={item} />}
					</List.ForEach>
					<PaginatedListFooter
						hasMore={snapshot.hasMore}
						loadMoreError={snapshot.loadMoreError}
						onRetry={model.loadMore}
						onLoadMore={model.loadMore}
					/>
				</Section>
			) : !snapshot.isLoading ? (
				<ContentUnavailableView
					title="No vulnerabilities"
					systemImage="checkmark.shield"
					description="Either no images have been scanned, or all findings have been filtered out."
					modifiers={[listRowBackground('clear')]}
				/>
			) : null}
		</>
	);
}

function environmentToolbarItem({
	title,
	systemImage,
	environments,
	disabled,
	action
}: {
	title: string;
	systemImage: string;
	environments: ListEnvironment[];
	disabled?: boolean;
	action: (environmentID: string) => void;
}) {
	const first = environments[0];
	if (environmentActionIsMenu(environments)) {
		return (
			<Stack.Toolbar.Menu
				icon={systemImage as SFSymbol}
				title={title}
				accessibilityLabel={title}
				disabled={disabled}
			>
				{environments.map((environment) => (
					<Stack.Toolbar.MenuAction key={environment.id} onPress={() => action(environment.id)}>
						{environmentTitle(environment)}
					</Stack.Toolbar.MenuAction>
				))}
			</Stack.Toolbar.Menu>
		);
	}
	if (!first) return null;
	return (
		<Stack.Toolbar.Button
			icon={systemImage as SFSymbol}
			accessibilityLabel={title}
			disabled={disabled}
			onPress={() => action(first.id)}
		/>
	);
}

function SecurityToolbar({ model }: { model: AllVulnerabilitiesModel }) {
	const { toolbar } = model;
	return (
		<AppToolbar>
			{toolbar.showsPatchEnvironmentAction
				? environmentToolbarItem({
						title: 'Patch images',
						systemImage: 'wrench.and.screwdriver',
						environments: model.patchEnvironments,
						action: model.openPatchTargets
					})
				: null}
			{toolbar.showsPatchLink ? (
				<Stack.Toolbar.Button
					icon="wrench.and.screwdriver"
					accessibilityLabel="Patch images"
					onPress={() => model.openPatchTargets(model.overviewEnvironmentID)}
				/>
			) : null}
			{toolbar.showsOverviewEnvironmentPicker ? (
				<Stack.Toolbar.Menu icon="server.rack" accessibilityLabel="Agent">
					{model.enabledEnvironments.map((environment) => (
						<Stack.Toolbar.MenuAction
							key={environment.id}
							isOn={environment.id === model.overviewEnvironmentID}
							onPress={() => model.selectOverviewEnvironment(environment.id)}
						>
							{environmentDisplayName(environment)}
						</Stack.Toolbar.MenuAction>
					))}
				</Stack.Toolbar.Menu>
			) : null}
			{toolbar.showsFindingsActions ? (
				<Stack.Toolbar.Button
					icon={
						model.filterCount > 0
							? 'line.3.horizontal.decrease.circle.fill'
							: 'line.3.horizontal.decrease.circle'
					}
					accessibilityLabel="Filter vulnerabilities"
					onPress={model.openFilter}
				/>
			) : null}
			{toolbar.showsFindingsActions && model.allEnvironments
				? environmentToolbarItem({
						title: 'Export CSV',
						systemImage: 'square.and.arrow.up',
						environments: model.exportEnvironments,
						disabled: toolbar.exportDisabled,
						action: model.exportCSV
					})
				: null}
			{toolbar.showsFindingsActions && !model.allEnvironments ? (
				<Stack.Toolbar.Button
					icon="square.and.arrow.up"
					accessibilityLabel="Export vulnerabilities as CSV"
					disabled={toolbar.exportDisabled}
					onPress={() => model.exportCSV(model.environmentID)}
				/>
			) : null}
		</AppToolbar>
	);
}

export function AllVulnerabilitiesView(props: AllVulnerabilitiesProps) {
	const model = useAllVulnerabilities(props);
	return (
		<>
			<Stack.Screen
				options={{
					title: 'Security',
					headerLargeTitleEnabled: false,
					headerTransparent: false,
					headerShadowVisible: false,
					headerStyle: { backgroundColor: colors.systemGroupedBackground }
				}}
			/>
			<SecurityToolbar model={model} />
			<View style={{ flex: 1 }}>
				<ScrollableTabBar
					selection={model.selectedSection}
					onSelectionChange={model.setSelectedSection}
					options={model.sectionOptions}
					accessibilityLabel="Security sections"
				/>
				<Host style={{ flex: 1 }}>
					{model.selectedSection === 'overview' ? (
						<SecurityOverview model={model} />
					) : (
						<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>
							<FindingsContent model={model} />
						</List>
					)}
				</Host>
			</View>
		</>
	);
}
