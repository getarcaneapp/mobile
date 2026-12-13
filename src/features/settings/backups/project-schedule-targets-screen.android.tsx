import { Stack } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { AdvancedGate } from '@/features/navigation/advanced-gate';
import type { GlobalProjectBackupOption } from '@/sdk/models/project/GlobalProjectBackup';
import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { VirtualizedSectionedList } from '@/ui/components/virtualized-sectioned-list';
import { Icon } from '@/ui/Icon';

import { AndroidErrorRetry } from './backup-android';
import { useProjectTargetsParam } from './backup-routes';
import {
	projectOptionTitle,
	projectTargetSubtitle,
	volumeTargetSubtitle
} from './project-schedule-model';
import {
	useProjectScheduleTargets,
	type ProjectScheduleTargetsModel
} from './use-project-schedules';

function CheckRow({
	title,
	subtitle,
	checked,
	disabled,
	onToggle
}: {
	title: string;
	subtitle: string;
	checked: boolean;
	disabled: boolean;
	onToggle: () => void;
}) {
	return (
		<Pressable
			onPress={onToggle}
			disabled={disabled}
			accessibilityRole="checkbox"
			accessibilityState={{ checked, disabled }}
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 56,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{title}
				</Text>
				{subtitle !== '' ? (
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={2}>
						{subtitle}
					</Text>
				) : null}
			</View>
			<Icon
				name={checked ? 'checkmark.square.fill' : 'square'}
				size={24}
				color={checked ? m3.primary : m3.onSurfaceVariant}
			/>
		</Pressable>
	);
}

function RowDivider({ isFirst }: { isFirst: boolean }) {
	if (isFirst) return null;
	return <View style={{ height: 0.5, marginLeft: 16, backgroundColor: colors.separator }} />;
}

type ProjectEntry = {
	key: string;
	type: 'project';
	option: GlobalProjectBackupOption;
	checked: boolean;
	grouped: { isFirst: boolean; isLast: boolean };
};

type VolumeRowItem = {
	id: string;
	key: string;
	subtitle: string;
	checked: boolean;
	option: GlobalProjectBackupOption;
};

function Header({ model }: { model: ProjectScheduleTargetsModel }) {
	return (
		<>
			{model.isLoading ? (
				<View style={{ padding: 24, alignItems: 'center' }}>
					<ArcaneLoadingView />
				</View>
			) : null}
			<AndroidErrorRetry message={model.errorMessage} onRetry={model.retry} />
		</>
	);
}

function EmptyMessage({ model }: { model: ProjectScheduleTargetsModel }) {
	const empty =
		model.target === 'projects' ? model.projects.length === 0 : model.volumeGroups.length === 0;
	if (!empty || model.isLoading || model.errorMessage !== undefined) return null;
	const title =
		model.search !== ''
			? `No results for “${model.search}”`
			: model.target === 'projects'
				? 'No projects'
				: 'No volumes';
	return (
		<Text
			style={[m3Type.bodyLarge, { color: colors.secondaryLabel, textAlign: 'center', padding: 32 }]}
		>
			{title}
		</Text>
	);
}

function ProjectTargets({ model }: { model: ProjectScheduleTargetsModel }) {
	const entries: ProjectEntry[] = model.projects.map((project, index) => ({
		key: project.id,
		type: 'project',
		option: project.option,
		checked: project.checked,
		grouped: groupPosition(index, model.projects.length)
	}));
	return (
		<GroupedFlashList
			data={entries}
			renderEntry={(entry) => (
				<>
					<RowDivider isFirst={entry.grouped.isFirst} />
					<CheckRow
						title={projectOptionTitle(entry.option)}
						subtitle={projectTargetSubtitle(entry.option)}
						checked={entry.checked}
						disabled={!model.canEdit}
						onToggle={() => model.setProjectChecked(entry.option, !entry.checked)}
					/>
				</>
			)}
			header={<Header model={model} />}
			footer={<EmptyMessage model={model} />}
			contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
		/>
	);
}

function VolumeTargets({ model }: { model: ProjectScheduleTargetsModel }) {
	const sections = model.volumeGroups.map((group) => ({
		id: group.id,
		title: group.title,
		items: group.items.map((item): VolumeRowItem => ({
			id: item.id,
			key: item.key,
			subtitle: volumeTargetSubtitle(item),
			checked: model.isVolumeChecked(group.option, item.key),
			option: group.option
		}))
	}));
	return (
		<VirtualizedSectionedList
			sections={sections}
			renderRow={(item) => (
				<CheckRow
					title={item.key}
					subtitle={item.subtitle}
					checked={item.checked}
					disabled={!model.canEdit}
					onToggle={() => model.setVolumeChecked(item.option, item.key, !item.checked)}
				/>
			)}
			header={<Header model={model} />}
			footer={<EmptyMessage model={model} />}
			contentContainerStyle={{ paddingBottom: 32 }}
		/>
	);
}

function ProjectScheduleTargetsContent() {
	const { policyID, target } = useProjectTargetsParam();
	const model = useProjectScheduleTargets(policyID, target);
	return (
		<>
			<Stack.Screen
				options={{
					title: model.mode === 'blocklist' ? `Excluded ${model.title}` : `Included ${model.title}`,
					headerSearchBarOptions: {
						placeholder: target === 'projects' ? 'Search projects' : 'Search volumes',
						onChangeText: (event) => model.setSearch(event.nativeEvent.text),
						onClose: () => model.setSearch('')
					}
				}}
			/>
			{!model.found ? null : model.target === 'projects' ? (
				<ProjectTargets model={model} />
			) : (
				<VolumeTargets model={model} />
			)}
		</>
	);
}

export function ProjectScheduleTargetsScreen() {
	return (
		<AdvancedGate>
			<ProjectScheduleTargetsContent />
		</AdvancedGate>
	);
}
