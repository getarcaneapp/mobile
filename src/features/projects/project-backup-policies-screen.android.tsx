import { View } from 'react-native';

import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormNumberField, FormTextField } from '@/ui/components/form-fields';

import { M3Section, SwitchRow, TextButtonRow } from '@/features/containers/android-material';
import { AndroidErrorText, AndroidFormScreen } from '@/features/settings/backups/backup-android';
import { BackupDestinationPicker } from '@/features/volumes/backup-destination-picker';

import {
	projectVolumeNote,
	projectVolumeSelectable,
	type ProjectBackupPolicyDraft
} from './project-backup-model';
import { ProjectVolumeChecklist } from './project-volume-checklist';
import {
	useProjectBackupPolicies,
	type ProjectBackupPoliciesModel
} from './use-project-backup-policies';

const backupNote = (volume: Parameters<typeof projectVolumeNote>[0]) =>
	projectVolumeNote(volume, 'backup');

function clampRetention(text: string): number {
	const value = parseInt(text, 10);
	return Number.isNaN(value) ? 0 : Math.min(Math.max(value, 0), 3650);
}

function PolicySection({
	model,
	policy
}: {
	model: ProjectBackupPoliciesModel;
	policy: ProjectBackupPolicyDraft;
}) {
	return (
		<>
			<M3Section title="Schedule">
				<SwitchRow
					title="Enabled"
					value={policy.enabled}
					onValueChange={(enabled) => model.update(policy.id, { enabled })}
				/>
				<FormTextField
					title="Cron schedule"
					placeholder="0 0 2 * * *"
					text={policy.schedule}
					onChangeText={(schedule) => model.update(policy.id, { schedule })}
					autocapitalization="never"
					autocorrectionDisabled
				/>
				<FormNumberField
					title={
						policy.retentionCount === 0
							? 'Keep all backups'
							: `Keep ${policy.retentionCount} backups`
					}
					placeholder="7"
					text={String(policy.retentionCount)}
					onChangeText={(text) => model.update(policy.id, { retentionCount: clampRetention(text) })}
					minValue={0}
					maxValue={3650}
				/>
				<SwitchRow
					title="Local Storage"
					value={policy.localEnabled}
					onValueChange={(localEnabled) => model.update(policy.id, { localEnabled })}
				/>
				{model.destinations.length > 0 || policy.s3Enabled ? (
					<SwitchRow
						title="S3 Storage"
						value={policy.s3Enabled}
						onValueChange={(s3Enabled) => model.update(policy.id, { s3Enabled })}
					/>
				) : null}
				{policy.s3Enabled ? (
					<BackupDestinationPicker
						selection={policy.s3DestinationId}
						onSelectionChange={(s3DestinationId) => model.update(policy.id, { s3DestinationId })}
						destinations={model.destinations}
					/>
				) : null}
				<SwitchRow
					title="Stop Containers"
					value={policy.stopContainers}
					onValueChange={(stopContainers) => model.update(policy.id, { stopContainers })}
				/>
			</M3Section>
			{model.volumes.length > 0 ? (
				<M3Section title="Volume Data">
					<ProjectVolumeChecklist
						volumes={model.volumes}
						isChecked={(volume) => model.isVolumeChecked(policy, volume)}
						isSelectable={projectVolumeSelectable}
						onChange={(volume, checked) => model.setVolumeChecked(policy, volume, checked)}
						note={backupNote}
					/>
				</M3Section>
			) : null}
			<M3Section>
				<TextButtonRow
					title="Remove Schedule"
					destructive
					onPress={() => model.remove(policy.id)}
				/>
			</M3Section>
		</>
	);
}

export function ProjectBackupPoliciesScreen() {
	const model = useProjectBackupPolicies();
	return (
		<AndroidFormScreen
			title="Backup Schedules"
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
				<PolicySection key={policy.id} model={model} policy={policy} />
			))}
			{model.ready ? (
				<M3Section>
					<TextButtonRow title="Add Schedule" onPress={model.add} />
				</M3Section>
			) : null}
		</AndroidFormScreen>
	);
}
