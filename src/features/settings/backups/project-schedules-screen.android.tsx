import { View } from 'react-native';

import { AdvancedGate } from '@/features/navigation/advanced-gate';
import { BackupDestinationPicker } from '@/features/volumes/backup-destination-picker';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormNumberField, FormPicker, FormTextField } from '@/ui/components/form-fields';

import { M3Section, SwitchRow, TextButtonRow } from '../shared/android-material';
import { AndroidErrorText, AndroidFormScreen, NavItem } from './backup-android';
import {
	projectSelectionOptions,
	projectSelectionSummary,
	projectVolumeSelectionOptions,
	volumeSelectionSummary,
	type ProjectScheduleDraft
} from './project-schedule-model';
import { useProjectSchedules, type ProjectSchedulesModel } from './use-project-schedules';

function clampRetention(text: string): number {
	const value = parseInt(text, 10);
	return Number.isNaN(value) ? 0 : Math.min(Math.max(value, 0), 3650);
}

function PolicySections({
	model,
	policy
}: {
	model: ProjectSchedulesModel;
	policy: ProjectScheduleDraft;
}) {
	const set = (patch: Partial<ProjectScheduleDraft>) => model.update(policy.id, patch);
	return (
		<>
			<M3Section title="Schedule">
				<SwitchRow
					title="Enabled"
					value={policy.enabled}
					onValueChange={(enabled) => set({ enabled })}
				/>
				<FormTextField
					title="Cron schedule"
					placeholder="0 0 2 * * *"
					text={policy.schedule}
					onChangeText={(schedule) => set({ schedule })}
					autocapitalization="never"
					autocorrectionDisabled
				/>
				<FormNumberField
					title={
						policy.retentionCount === 0
							? 'Keep all backups'
							: `Keep ${policy.retentionCount} backups per project`
					}
					placeholder="7"
					text={String(policy.retentionCount)}
					onChangeText={(text) => set({ retentionCount: clampRetention(text) })}
					minValue={0}
					maxValue={3650}
				/>
				<SwitchRow
					title="Local Storage"
					value={policy.localEnabled}
					onValueChange={(localEnabled) => set({ localEnabled })}
				/>
				{model.destinations.length > 0 || policy.s3Enabled ? (
					<SwitchRow
						title="S3 Storage"
						value={policy.s3Enabled}
						onValueChange={(s3Enabled) => set({ s3Enabled })}
					/>
				) : null}
				{policy.s3Enabled ? (
					<BackupDestinationPicker
						selection={policy.s3DestinationId}
						onSelectionChange={(s3DestinationId) => set({ s3DestinationId })}
						destinations={model.destinations}
					/>
				) : null}
				<SwitchRow
					title="Stop Containers"
					value={policy.stopContainers}
					onValueChange={(stopContainers) => set({ stopContainers })}
				/>
			</M3Section>
			<M3Section title="Scope">
				<FormPicker
					title="Projects"
					selection={policy.selectionMode}
					onSelectionChange={(selectionMode) => set({ selectionMode })}
					options={projectSelectionOptions}
				/>
				{policy.selectionMode !== 'all' ? (
					<NavItem
						title={policy.selectionMode === 'allowlist' ? 'Included' : 'Excluded'}
						supporting={projectSelectionSummary(policy)}
						onPress={() => model.openTargets(policy.id, 'projects')}
					/>
				) : null}
				{model.supportsVolumeSelection ? (
					<>
						<FormPicker
							title="Volumes"
							selection={policy.volumeSelectionMode}
							onSelectionChange={(volumeSelectionMode) => set({ volumeSelectionMode })}
							options={projectVolumeSelectionOptions}
						/>
						{policy.volumeSelectionMode !== 'all' ? (
							<NavItem
								title={policy.volumeSelectionMode === 'allowlist' ? 'Included' : 'Excluded'}
								supporting={volumeSelectionSummary(policy)}
								onPress={() => model.openTargets(policy.id, 'volumes')}
							/>
						) : null}
					</>
				) : null}
			</M3Section>
			<M3Section>
				{model.canRun(policy) ? (
					<TextButtonRow title="Back Up Now" onPress={() => model.run(policy.id)} />
				) : null}
				<TextButtonRow
					title="Remove Schedule"
					destructive
					onPress={() => model.remove(policy.id)}
				/>
			</M3Section>
		</>
	);
}

function ProjectSchedulesContent() {
	const model = useProjectSchedules();
	return (
		<AndroidFormScreen
			title="Project Backup Policies"
			disabled={model.busy || !model.canEdit}
			confirm={
				model.canEdit ? { label: 'Save', disabled: !model.canSave, onPress: model.save } : undefined
			}
		>
			<AndroidErrorText message={model.errorMessage} />
			{model.isLoading ? (
				<View style={{ padding: 24, alignItems: 'center' }}>
					<ArcaneLoadingView />
				</View>
			) : null}
			{model.policies.map((policy) => (
				<PolicySections key={policy.id} model={model} policy={policy} />
			))}
			{model.ready && model.canEdit ? (
				<M3Section>
					<TextButtonRow title="Add Schedule" onPress={model.add} />
				</M3Section>
			) : null}
		</AndroidFormScreen>
	);
}

export function ProjectSchedulesScreen() {
	return (
		<AdvancedGate>
			<ProjectSchedulesContent />
		</AdvancedGate>
	);
}
