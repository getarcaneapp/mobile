import { Host } from '@/ui/host';
import { ActiveFilters, NoResourceResults } from '@/ui/components/active-filters';
import { UnavailableView } from '@/ui/components/unavailable-view';
import {
	Button,
	ContextMenu,
	HStack,
	List,
	Section,
	Spacer,
	SwipeActions,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	buttonStyle,
	font,
	foregroundStyle,
	listStyle,
	refreshable,
	tint,
	contentShape,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';
import { View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { colors, systemColors } from '@/theme/colors';
import {
	EnvironmentActionButton,
	EnvironmentLabel,
	EnvironmentLoadFailuresSection
} from '@/ui/components/environment-label';
import { DestructiveLabel, ResourceCountSectionHeader } from '@/ui/components/labels';
import { PaginatedListFooter, ResourceListContainer } from '@/ui/components/paginated-list';
import { RowIcon } from '@/ui/components/row-icon';
import { RowPreviewCard } from '@/ui/components/row-preview-card';
import { environmentTitle } from '@/ui/components/environment-label.types';
import { ScrollableTabBar } from '@/ui/components/scrollable-tab-bar';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { DisclosureChevron } from '@/ui/settings-row';
import { useToolbarIcons } from '@/ui/toolbar-icon';

import { useEnvironmentRowColor } from '@/features/containers/hooks';

import {
	networkContainerCount,
	networkIsInternal,
	networkDriverName,
	networkPreview,
	type NetworkItem
} from './network-model';
import { NetworkTopologyView } from './network-topology-screen';
import { networksViewOptions, type NetworksScreenProps, type NetworksView } from './networks-view';
import { useNetworksList, type NetworksListModel } from './use-networks-list';

export function NetworkRow({
	network,
	environmentName,
	environmentColor
}: {
	network: NetworkItem['value'];
	environmentName?: string;
	environmentColor?: string;
}) {
	const count = networkContainerCount(network);
	return (
		<HStack spacing={12}>
			<RowIcon systemImage="network" tint={systemColors.teal} />
			<VStack alignment="leading" spacing={4}>
				<Text modifiers={[font({ textStyle: 'body' })]}>{network.name}</Text>
				<HStack spacing={8}>
					<Text
						modifiers={[
							font({ textStyle: 'subheadline' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' })
						]}
					>
						{networkDriverName(network.driver)}
					</Text>
					{networkIsInternal(network) ? (
						<Text
							modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(systemColors.orange)]}
						>
							• Internal
						</Text>
					) : null}
					{count > 0 ? (
						<HStack
							spacing={3}
							modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(systemColors.teal)]}
						>
							<Image systemName="cube.box.fill" />
							<Text>{String(count)}</Text>
						</HStack>
					) : null}
				</HStack>
				<EnvironmentLabel name={environmentName} color={environmentColor} />
			</VStack>
			<Spacer minLength={0} />
		</HStack>
	);
}

function NetworkPreview({ network }: { network: NetworkItem }) {
	const preview = networkPreview(network);
	return (
		<RowPreviewCard
			icon="network"
			iconColor={systemColors.teal}
			title={preview.title}
			badges={preview.badges}
			details={preview.details}
		/>
	);
}

function NetworkLink({
	model,
	network,
	deletable
}: {
	model: NetworksListModel;
	network: NetworkItem;
	deletable: boolean;
}) {
	const environmentColor = useEnvironmentRowColor(network.environmentID, network.environmentName);
	const link = (
		<ContextMenu>
			<ContextMenu.Trigger>
				<Button
					onPress={() => model.openDetail(network)}
					modifiers={[buttonStyle('plain'), contentShape(shapes.rectangle())]}
				>
					<HStack>
						<NetworkRow
							network={network.value}
							environmentName={network.environmentName}
							environmentColor={environmentColor}
						/>
						<DisclosureChevron />
					</HStack>
				</Button>
			</ContextMenu.Trigger>
			<ContextMenu.Items>
				{deletable ? (
					<Button
						role="destructive"
						onPress={() => model.requestDelete(network)}
						modifiers={[tint(systemColors.red)]}
					>
						<DestructiveLabel text="Delete" />
					</Button>
				) : null}
			</ContextMenu.Items>
			<ContextMenu.Preview>
				<NetworkPreview network={network} />
			</ContextMenu.Preview>
		</ContextMenu>
	);
	if (!deletable) return link;
	return (
		<SwipeActions>
			{link}
			<SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
				<Button
					label="Delete"
					systemImage="trash"
					onPress={() => model.requestDelete(network)}
					modifiers={[tint(systemColors.red)]}
				/>
			</SwipeActions.Actions>
		</SwipeActions>
	);
}

function NetworksToolbar({ model }: { model: NetworksListModel }) {
	const accent = useAccentColor();
	const filterIcon =
		model.activeFilterCount > 0
			? 'line.3.horizontal.decrease.circle.fill'
			: 'line.3.horizontal.decrease.circle';
	const icon = useToolbarIcons([filterIcon, 'plus', 'trash']);
	const environments = model.listEnvironments;
	const createIsMenu =
		model.allEnvironments && (environments.length > 1 || environments[0]?.name !== undefined);
	return (
		<AppToolbar placement="right" tintColor={accent}>
			<Stack.Toolbar.Button
				icon={icon(filterIcon)}
				separateBackground
				accessibilityLabel="Filter"
				onPress={model.openFilter}
			/>
			{createIsMenu ? (
				<Stack.Toolbar.Menu icon={icon('plus')} accessibilityLabel="Create network">
					{environments.map((environment) => (
						<Stack.Toolbar.MenuAction
							key={environment.id}
							onPress={() => model.presentCreateSheet(environment.id)}
						>
							{environmentTitle(environment)}
						</Stack.Toolbar.MenuAction>
					))}
				</Stack.Toolbar.Menu>
			) : (
				<Stack.Toolbar.Button
					icon={icon('plus')}
					accessibilityLabel="Create network"
					onPress={() => model.presentCreateSheet(environments[0]?.id ?? model.environmentID)}
				/>
			)}
			<Stack.Toolbar.Button
				icon={icon('trash')}
				tintColor={systemColors.red}
				accessibilityLabel="Prune unused networks"
				disabled={model.allEnvironments && model.isOperationRunning}
				onPress={model.requestPrune}
			/>
		</AppToolbar>
	);
}

export function NetworksScreen({ view, onViewChange, ...props }: NetworksScreenProps) {
	const model = useNetworksList(props);
	const { snapshot, networks, systemNetworks, userNetworks } = model;

	const visibleCount = systemNetworks.length + userNetworks.length;
	const isFiltered = visibleCount < networks.length;
	let content;
	if (snapshot.errorMessage !== undefined && networks.length === 0) {
		content = (
			<UnavailableView
				title="Couldn't Load Networks"
				systemImage="exclamationmark.triangle"
				description={snapshot.errorMessage}
				actions={[{ title: 'Retry', onPress: () => void model.loadNetworks() }]}
			/>
		);
	} else if (networks.length === 0 && !model.clearAction) {
		content = (
			<UnavailableView
				title="No Networks"
				systemImage="network"
				description={
					props.allEnvironments
						? 'No networks found in any agent.'
						: 'No networks found in this agent.'
				}
			>
				{props.allEnvironments ? (
					<EnvironmentActionButton
						title="Create Network"
						systemImage="plus"
						environments={model.listEnvironments}
						action={model.presentCreateSheet}
					/>
				) : (
					<Button
						label="Create Network"
						onPress={() => model.presentCreateSheet(props.environmentID)}
					/>
				)}
			</UnavailableView>
		);
	} else if (visibleCount === 0 && !snapshot.hasMore) {
		content = <NoResourceResults model={model} />;
	} else {
		const countHeader = (title: string) => (
			<ResourceCountSectionHeader
				title={title}
				loadedCount={isFiltered ? visibleCount : networks.length}
				totalCount={isFiltered ? undefined : snapshot.totalItems}
				hasMore={!isFiltered && snapshot.hasMore}
				spansSections={systemNetworks.length > 0 && userNetworks.length > 0}
			/>
		);
		content = (
			<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>
				{model.activeFilterCount > 0 ? <ActiveFilters filters={model.activeFilters} /> : null}
				<EnvironmentLoadFailuresSection
					failures={snapshot.failedEnvironments.map((failure) => ({
						...failure,
						id: failure.environment.id
					}))}
					retry={() => void model.loadNetworks()}
				/>
				{systemNetworks.length > 0 ? (
					<Section
						header={countHeader('Built-in')}
						footer={<Text>Built-in Docker networks can't be removed.</Text>}
					>
						<List.ForEach data={systemNetworks} keyExtractor={stableItemKey} estimatedItemSize={48}>
							{({ item }) => <NetworkLink model={model} network={item} deletable={false} />}
						</List.ForEach>
					</Section>
				) : null}
				{userNetworks.length > 0 ? (
					<Section
						header={systemNetworks.length === 0 ? countHeader('Custom') : <Text>Custom</Text>}
					>
						<List.ForEach data={userNetworks} keyExtractor={stableItemKey} estimatedItemSize={48}>
							{({ item }) => <NetworkLink model={model} network={item} deletable />}
						</List.ForEach>
					</Section>
				) : null}
				<PaginatedListFooter
					hasMore={snapshot.hasMore}
					loadMoreError={snapshot.loadMoreError}
					onRetry={() => void model.loadMore()}
					onLoadMore={() => void model.loadMore()}
				/>
			</List>
		);
	}

	const list = (
		<Host style={{ flex: 1 }}>
			<ResourceListContainer
				isLoading={snapshot.isLoading && networks.length === 0}
				label="Loading networks…"
				compact
			>
				{content}
			</ResourceListContainer>
		</Host>
	);
	const showsTopology = view === 'topology';
	const changeView = (next: NetworksView) => {
		if (next === 'topology') model.setSearchText('');
		onViewChange(next);
	};
	const headerOptions =
		view === undefined
			? {
					headerLargeTitleEnabled: true,
					headerTransparent: true,
					headerShadowVisible: undefined,
					headerStyle: undefined
				}
			: {
					headerLargeTitleEnabled: false,
					headerTransparent: false,
					headerShadowVisible: false,
					headerStyle: { backgroundColor: colors.systemGroupedBackground }
				};

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Networks',
					...headerOptions,
					headerSearchBarOptions: showsTopology
						? undefined
						: {
								ref: model.searchBar,
								placeholder: 'Search networks',
								hideWhenScrolling: false,
								onChangeText: (event) => model.setSearchText(event.nativeEvent.text),
								onCancelButtonPress: () => model.setSearchText('')
							}
				}}
			/>
			{showsTopology ? null : <NetworksToolbar model={model} />}
			{view === undefined ? (
				list
			) : (
				<View style={{ flex: 1 }}>
					<ScrollableTabBar
						selection={view}
						onSelectionChange={changeView}
						options={networksViewOptions}
						accessibilityLabel="Networks views"
					/>
					{showsTopology ? (
						<NetworkTopologyView
							environmentID={props.environmentID}
							allEnvironments={model.allEnvironments}
							embedded
						/>
					) : (
						list
					)}
				</View>
			)}
		</>
	);
}
