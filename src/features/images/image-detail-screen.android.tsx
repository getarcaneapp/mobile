import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';

import { M3Section, ValueRow } from '@/features/containers/android-material';
import { AndroidToolbar, type AndroidToolbarItem } from '@/features/containers/android-toolbar';
import { containerDisplayName, containerIsRunning } from '@/features/containers/container-model';
import { ImageVulnerabilitiesView } from '@/features/images/security/image-vulnerabilities-view';
import {
	useCanPatchImage,
	useSecurityNavigation
} from '@/features/images/security/security-routes';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { ErrorBanner } from '@/ui/components/error-banner';
import { UpdateStateBadge } from '@/ui/components/labels';
import { StatusIcon } from '@/ui/components/resource-status-badge';
import { ScrollableTabBar } from '@/ui/components/scrollable-tab-bar';
import type { ActionButtonItem } from '@/ui/components/toolbar';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { VirtualizedSectionedList } from '@/ui/components/virtualized-sectioned-list';
import { Icon } from '@/ui/Icon';

import { byteString, imageConfigRows, imageLabels, shortPredicateName } from './image-model';
import { useImageNavigation } from './image-routes';
import { ImageAttestationsView, ImageHistoryView } from './image-tabs';
import {
	headerDate,
	imageDetailSections,
	useImageDetail,
	type ImageDetailModel
} from './use-image-detail';
import { useImageAttestations, type ImageAttestationsModel } from './use-image-tabs';
import { useImageUsage, type ImageUsageRow } from './use-image-usage';

function LinkItem({
	title,
	onPress,
	leading
}: {
	title: string;
	onPress: () => void;
	leading?: React.ReactNode;
}) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 10,
				minHeight: 52,
				paddingHorizontal: 16
			}}
		>
			{leading}
			<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>{title}</Text>
			<Icon name="chevron.right" size={16} color={colors.secondaryLabel} />
		</Pressable>
	);
}

function ImageUsageItem({ row }: { row: ImageUsageRow }) {
	const isProject = row.group.kind === 'project';
	return (
		<Pressable
			onPress={row.open}
			disabled={!row.open}
			accessibilityRole={row.open ? 'button' : undefined}
			android_ripple={row.open ? { color: colors.separator as string } : undefined}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 64,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<Icon
				name={isProject ? 'folder.fill' : 'square.stack.3d.up'}
				size={24}
				color={isProject ? systemColors.blue : systemColors.indigo}
			/>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{row.group.name}
				</Text>
				<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={1}>
					{row.subtitle}
				</Text>
			</View>
			{row.open ? <Icon name="chevron.right" size={16} color={colors.secondaryLabel} /> : null}
		</Pressable>
	);
}

function ImageHeader({ model }: { model: ImageDetailModel }) {
	const { details } = model;
	const caption = [m3Type.labelSmall, { color: colors.secondaryLabel }];
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
			<View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
				<Icon name="square.3.layers.3d.top.filled" size={28} color={systemColors.purple} />
			</View>
			<View style={{ flex: 1, gap: 3 }}>
				<Text style={[m3Type.titleMedium, { color: colors.label }]}>{model.displayName}</Text>
				<Text
					numberOfLines={1}
					ellipsizeMode="middle"
					style={{ fontFamily: monoFamily, fontSize: 11, color: colors.secondaryLabel }}
				>
					{model.image.id}
				</Text>
				<Text style={caption}>{byteString(model.image.size)}</Text>
				{details ? (
					<>
						<Text style={caption}>{`${details.os}/${details.architecture}`}</Text>
						<Text style={caption}>{headerDate(details.created)}</Text>
					</>
				) : null}
				{model.isCheckingUpdate ? (
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
						<ActivityIndicator size="small" />
						<Text style={caption}>Checking…</Text>
					</View>
				) : model.updateState.kind !== 'unknown' ? (
					<UpdateStateBadge state={model.updateState} />
				) : null}
				{model.versionChange ? <Text style={caption}>{model.versionChange}</Text> : null}
			</View>
		</View>
	);
}

type OverviewItem =
	| ImageDetailModel['usingContainers'][number]
	| { id: string; usage: ImageUsageRow }
	| { id: string; tag: string };

function OverviewTab({ model }: { model: ImageDetailModel }) {
	const [refreshing, setRefreshing] = useState(false);
	const { details, usingContainers } = model;
	const configRows = details ? imageConfigRows(details.config, imageLabels(model.image)) : [];
	const usage = useImageUsage(model.environmentID, usingContainers);
	return (
		<VirtualizedSectionedList<string, OverviewItem>
			sections={[
				{
					id: 'usage',
					title: 'Projects and Stacks',
					items: usage.map((row) => ({ id: row.group.key, usage: row }))
				},
				{ id: 'containers', title: `Used By (${usingContainers.length})`, items: usingContainers },
				{
					id: 'tags',
					title: 'Tags',
					items:
						details && details.repoTags.length > 1
							? details.repoTags.map((tag) => ({ id: tag, tag }))
							: []
				}
			]}
			renderRow={(item) => {
				if ('usage' in item) return <ImageUsageItem row={item.usage} />;
				if ('tag' in item)
					return (
						<Text
							selectable
							style={{
								fontFamily: monoFamily,
								fontSize: 12,
								color: colors.label,
								paddingHorizontal: 16,
								paddingVertical: 12
							}}
						>
							{item.tag}
						</Text>
					);
				const container = item;
				return (
					<LinkItem
						title={containerDisplayName(container)}
						onPress={() => model.openContainer(container)}
						leading={
							<StatusIcon status={container.status} isLive={containerIsRunning(container)} />
						}
					/>
				);
			}}
			contentContainerStyle={{ paddingBottom: 32 }}
			refreshControl={
				<RefreshControl
					refreshing={refreshing}
					onRefresh={() => {
						setRefreshing(true);
						void model.refresh().finally(() => setRefreshing(false));
					}}
				/>
			}
			header={
				<>
					<M3Section>
						<ImageHeader model={model} />
					</M3Section>
					{model.loadError !== undefined ? (
						<M3Section>
							<ErrorBanner message={model.loadError} retry={() => void model.refresh()} />
						</M3Section>
					) : null}
					{details ? (
						<>
							<M3Section title="Overview">
								{model.metadataItems(details).map((item) => (
									<ValueRow key={item.label} title={item.label} value={item.value} />
								))}
							</M3Section>
							<M3Section title="Identity">
								<ValueRow title="Image ID" value={details.id} monospaced />
								{details.repoTags.length === 1 ? (
									<ValueRow title="Tag" value={details.repoTags[0] ?? ''} monospaced />
								) : null}
							</M3Section>
						</>
					) : model.isLoading ? (
						<View style={{ padding: 24, alignItems: 'center' }}>
							<ArcaneLoadingView />
						</View>
					) : null}
				</>
			}
			footer={
				configRows.length > 0 ? (
					<M3Section title="Image Config">
						{configRows.map((row) =>
							row.kind === 'link' ? (
								<LinkItem
									key={row.title}
									title={row.title}
									onPress={() => model.openConfigPage(row.page)}
								/>
							) : (
								<ValueRow
									key={row.label}
									title={row.label}
									value={row.value}
									monospaced={row.kind === 'value'}
								/>
							)
						)}
					</M3Section>
				) : null
			}
		/>
	);
}

function ImageDetailToolbar({
	model,
	attestations
}: {
	model: ImageDetailModel;
	attestations: ImageAttestationsModel;
}) {
	const security = useSecurityNavigation();
	const canPatch = useCanPatchImage(model.environmentID);
	const [pending, setPending] = useState<ActionButtonItem>();
	useItemDeleteConfirmation(pending, setPending, (item) => ({
		title: `${item.title}?`,
		message: item.confirmationMessage ?? `Are you sure you want to ${item.title.toLowerCase()}?`,
		icon: item.systemImage,
		actions: [{ title: item.title, action: item.action }]
	}));
	const { primary, overflow, runningItemID, isDisabled } = model.toolbar;
	const handle = (item: ActionButtonItem) =>
		item.role === 'destructive' ? setPending(item) : item.action();
	const disabled = (item: ActionButtonItem) =>
		isDisabled || (runningItemID !== undefined && runningItemID !== item.id);
	const items: AndroidToolbarItem[] = [];
	if (model.selectedSection === 'attestations' && attestations.predicateTypes.length > 1) {
		items.push({
			kind: 'menu',
			id: 'predicate',
			icon:
				attestations.selectedPredicateType === undefined
					? 'line.3.horizontal.decrease.circle'
					: 'line.3.horizontal.decrease.circle.fill',
			label: 'Filter by predicate type',
			items: [
				{
					id: 'all',
					title: 'All Types',
					checked: attestations.selectedPredicateType === undefined,
					onPress: () => attestations.setSelectedPredicateType(undefined)
				},
				...attestations.predicateTypes.map((type) => ({
					id: type,
					title: shortPredicateName(type),
					checked: attestations.selectedPredicateType === type,
					onPress: () => attestations.setSelectedPredicateType(type)
				}))
			]
		});
	}
	if (model.selectedSection === 'vulnerabilities' && canPatch) {
		items.push({
			kind: 'button',
			id: 'patch',
			icon: 'wrench.and.screwdriver',
			label: 'Patch image',
			onPress: () => security.openImagePatch(model.environmentID, model.image.id, model.displayName)
		});
	}
	if (model.exportedImage) {
		items.push({
			kind: 'button',
			id: 'share',
			icon: 'square.and.arrow.up',
			label: 'Share image archive',
			onPress: model.shareExport
		});
	}
	items.push(
		runningItemID === primary.id
			? { kind: 'spinner', id: primary.id, label: primary.title }
			: {
					kind: 'button',
					id: primary.id,
					icon: primary.systemImage,
					label: primary.title,
					color: primary.tint,
					disabled: disabled(primary),
					onPress: () => handle(primary)
				}
	);
	items.push({
		kind: 'menu',
		id: 'overflow',
		icon: 'ellipsis.circle',
		label: 'More actions',
		disabled: isDisabled,
		items: overflow.map((item) => ({
			id: item.id,
			title: item.title,
			destructive: item.role === 'destructive',
			disabled: disabled(item),
			onPress: () => handle(item)
		}))
	});
	return <AndroidToolbar items={items} />;
}

export function ImageDetailScreen() {
	const { id = '', envID = '0' } = useLocalSearchParams<{ id?: string; envID?: string }>();
	const model = useImageDetail(envID, id);
	const nav = useImageNavigation();
	const attestations = useImageAttestations(envID, id, model.selectedSection === 'attestations');

	return (
		<>
			<Stack.Screen options={{ title: 'Image Details' }} />
			<ImageDetailToolbar model={model} attestations={attestations} />
			<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
				<ScrollableTabBar
					selection={model.selectedSection}
					onSelectionChange={model.setSelectedSection}
					options={imageDetailSections}
					accessibilityLabel="Image detail sections"
				/>
				<View style={{ flex: 1 }}>
					{model.selectedSection === 'overview' ? <OverviewTab model={model} /> : null}
					{model.selectedSection === 'history' ? (
						<ImageHistoryView environmentID={envID} imageID={model.image.id} />
					) : null}
					{model.selectedSection === 'attestations' ? (
						<ImageAttestationsView
							model={attestations}
							onOpen={(attestation) => nav.openAttestation(envID, model.image.id, attestation)}
						/>
					) : null}
					{model.selectedSection === 'vulnerabilities' ? (
						<ImageVulnerabilitiesView
							imageID={model.image.id}
							imageDisplayName={model.displayName}
							environmentID={envID}
							embedded
						/>
					) : null}
				</View>
			</View>
		</>
	);
}
