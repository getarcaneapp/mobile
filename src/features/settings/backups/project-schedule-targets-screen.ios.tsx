import {
	Button,
	ContentUnavailableView,
	HStack,
	List,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	listStyle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { AdvancedGate } from '@/features/navigation/advanced-gate';
import type { GlobalProjectBackupOption } from '@/sdk/models/project/GlobalProjectBackup';
import { useAccentColor } from '@/theme/accent';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { StableSectionedList } from '@/ui/components/stable-sectioned-list';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { Image } from '@/ui/components/swiftui-image';
import { Host } from '@/ui/host';

import { useProjectTargetsParam } from './backup-routes';
import { ErrorRetryRows } from './backup-rows';
import {
	projectOptionTitle,
	projectTargetSubtitle,
	volumeTargetSubtitle
} from './project-schedule-model';
import {
	useProjectScheduleTargets,
	type ProjectScheduleTargetsModel
} from './use-project-schedules';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function CheckRow({
	title,
	subtitle,
	checked,
	isDisabled,
	accent,
	onToggle
}: {
	title: string;
	subtitle: string;
	checked: boolean;
	isDisabled: boolean;
	accent: string;
	onToggle: () => void;
}) {
	return (
		<Button onPress={onToggle} modifiers={[buttonStyle('plain'), disabled(isDisabled)]}>
			<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
				<VStack alignment="leading" spacing={2}>
					<Text>{title}</Text>
					{subtitle !== '' ? (
						<Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
							{subtitle}
						</Text>
					) : null}
				</VStack>
				<Spacer />
				{checked ? <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} /> : null}
			</HStack>
		</Button>
	);
}

type VolumeRowItem = {
	id: string;
	key: string;
	subtitle: string;
	checked: boolean;
	option: GlobalProjectBackupOption;
};

function TargetRows({ model, accent }: { model: ProjectScheduleTargetsModel; accent: string }) {
	if (model.target === 'projects') {
		return (
			<Section>
				<List.ForEach data={model.projects} keyExtractor={stableItemKey} estimatedItemSize={56}>
					{({ item }) => (
						<CheckRow
							title={projectOptionTitle(item.option)}
							subtitle={projectTargetSubtitle(item.option)}
							checked={item.checked}
							isDisabled={!model.canEdit}
							accent={accent}
							onToggle={() => model.setProjectChecked(item.option, !item.checked)}
						/>
					)}
				</List.ForEach>
			</Section>
		);
	}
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
		<StableSectionedList
			sections={sections}
			estimatedItemSize={56}
			renderRow={(item) => (
				<CheckRow
					title={item.key}
					subtitle={item.subtitle}
					checked={item.checked}
					isDisabled={!model.canEdit}
					accent={accent}
					onToggle={() => model.setVolumeChecked(item.option, item.key, !item.checked)}
				/>
			)}
		/>
	);
}

function ProjectScheduleTargetsContent() {
	const { policyID, target } = useProjectTargetsParam();
	const model = useProjectScheduleTargets(policyID, target);
	const accent = useAccentColor();
	const empty =
		model.target === 'projects' ? model.projects.length === 0 : model.volumeGroups.length === 0;

	return (
		<>
			<Stack.Screen
				options={{
					title: model.mode === 'blocklist' ? `Excluded ${model.title}` : `Included ${model.title}`,
					headerLargeTitleEnabled: false,
					headerSearchBarOptions: {
						onChangeText: (event) => model.setSearch(event.nativeEvent.text),
						onCancelButtonPress: () => model.setSearch('')
					}
				}}
			/>
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped')]}>
					{model.isLoading ? <ArcaneLoadingViewSwiftUI label="Loading…" fillsWidth /> : null}
					<ErrorRetryRows message={model.errorMessage} onRetry={model.retry} />
					{model.found ? <TargetRows model={model} accent={accent} /> : null}
					{empty && !model.isLoading && model.errorMessage === undefined ? (
						<ContentUnavailableView
							title={
								model.search !== ''
									? `No Results for “${model.search}”`
									: model.target === 'projects'
										? 'No Projects'
										: 'No Volumes'
							}
							systemImage={model.search !== '' ? 'magnifyingglass' : 'square.stack.3d.up'}
						/>
					) : null}
				</List>
			</Host>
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
