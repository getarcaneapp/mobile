import { Button, ProgressView, Section, Spacer, Text, Toggle } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';

import { AdvancedGate } from '@/features/navigation/advanced-gate';
import { BackupDestinationPicker } from '@/features/volumes/backup-destination-picker';
import { EnvironmentID } from '@/sdk/client/environment';
import { FormNumberField, FormPicker } from '@/ui/components/form-fields';
import { boundedNumber } from '@/ui/components/form-fields.types';
import { ScheduleField } from '@/ui/components/schedule-field';

import { BackupFormChrome } from './backup-form-chrome';
import { NavigationRow } from './backup-rows';
import {
	projectSelectionOptions,
	projectSelectionSummary,
	projectVolumeSelectionOptions,
	volumeSelectionSummary,
	type ProjectScheduleDraft
} from './project-schedule-model';
import { useProjectSchedules, type ProjectSchedulesModel } from './use-project-schedules';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function SummaryRow({
	title,
	value,
	onPress
}: {
	title: string;
	value: string;
	onPress: () => void;
}) {
	return (
		<NavigationRow onPress={onPress}>
			<Text>{title}</Text>
			<Spacer />
			<Text modifiers={[foregroundStyle(secondary)]}>{value}</Text>
		</NavigationRow>
	);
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
			<Section title="Schedule">
				<Toggle
					label="Enabled"
					isOn={policy.enabled}
					onIsOnChange={(enabled) => set({ enabled })}
				/>
				<ScheduleField
					value={policy.schedule}
					onChange={(schedule) => set({ schedule })}
					environmentID={EnvironmentID.localDocker}
				/>
				<FormNumberField
					title="Backups to keep per project"
					helper={policy.retentionCount === 0 ? 'Keeps all backups' : undefined}
					placeholder="7"
					text={String(policy.retentionCount)}
					onChangeText={(text) => set({ retentionCount: boundedNumber(text, 0, 3650) })}
					minValue={0}
					maxValue={3650}
				/>
				<Toggle
					label="Local Storage"
					isOn={policy.localEnabled}
					onIsOnChange={(localEnabled) => set({ localEnabled })}
				/>
				{model.destinations.length > 0 || policy.s3Enabled ? (
					<Toggle
						label="S3 Storage"
						isOn={policy.s3Enabled}
						onIsOnChange={(s3Enabled) => set({ s3Enabled })}
					/>
				) : null}
				{policy.s3Enabled ? (
					<BackupDestinationPicker
						selection={policy.s3DestinationId}
						onSelectionChange={(s3DestinationId) => set({ s3DestinationId })}
						destinations={model.destinations}
					/>
				) : null}
				<Toggle
					label="Stop Containers"
					isOn={policy.stopContainers}
					onIsOnChange={(stopContainers) => set({ stopContainers })}
				/>
			</Section>
			<Section title="Scope">
				<FormPicker
					title="Projects"
					selection={policy.selectionMode}
					onSelectionChange={(selectionMode) => set({ selectionMode })}
					options={projectSelectionOptions}
				/>
				{policy.selectionMode !== 'all' ? (
					<SummaryRow
						title={policy.selectionMode === 'allowlist' ? 'Included' : 'Excluded'}
						value={projectSelectionSummary(policy)}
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
							<SummaryRow
								title={policy.volumeSelectionMode === 'allowlist' ? 'Included' : 'Excluded'}
								value={volumeSelectionSummary(policy)}
								onPress={() => model.openTargets(policy.id, 'volumes')}
							/>
						) : null}
					</>
				) : null}
			</Section>
			<Section>
				{model.canRun(policy) ? (
					<Button
						label="Back Up Now"
						systemImage="play.fill"
						onPress={() => model.run(policy.id)}
					/>
				) : null}
				<Button
					label="Remove Schedule"
					role="destructive"
					onPress={() => model.remove(policy.id)}
				/>
			</Section>
		</>
	);
}

function ProjectSchedulesContent() {
	const model = useProjectSchedules();
	return (
		<BackupFormChrome
			error={model.formError}
			title="Project Backup Policies"
			presentation="push"
			disabled={model.busy || !model.canEdit}
			confirm={
				model.canEdit ? { label: 'Save', disabled: !model.canSave, onPress: model.save } : undefined
			}
		>
			{model.isLoading ? <ProgressView /> : null}
			{model.policies.map((policy) => (
				<PolicySections key={policy.id} model={model} policy={policy} />
			))}
			{model.ready && model.canEdit ? (
				<Section>
					<Button label="Add Schedule" systemImage="plus" onPress={model.add} />
				</Section>
			) : null}
		</BackupFormChrome>
	);
}

export function ProjectSchedulesScreen() {
	return (
		<AdvancedGate>
			<ProjectSchedulesContent />
		</AdvancedGate>
	);
}
