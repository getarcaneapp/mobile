import { Host } from '@/ui/host';
import { Button, Form, ProgressView, Section, Stepper, Text, Toggle } from '@expo/ui/swift-ui';
import { disabled, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { systemColors } from '@/theme/colors';
import { useAccentColor } from '@/theme/accent';
import { AppToolbar } from '@/ui/app-toolbar';
import { FormTextField } from '@/ui/components/form-fields';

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

function PolicySection({
	model,
	policy
}: {
	model: ProjectBackupPoliciesModel;
	policy: ProjectBackupPolicyDraft;
}) {
	return (
		<>
			<Section title="Schedule">
				<Toggle
					label="Enabled"
					isOn={policy.enabled}
					onIsOnChange={(enabled) => model.update(policy.id, { enabled })}
				/>
				<FormTextField
					title="Cron schedule"
					placeholder="0 0 2 * * *"
					text={policy.schedule}
					onChangeText={(schedule) => model.update(policy.id, { schedule })}
					autocapitalization="never"
					autocorrectionDisabled
				/>
				<Stepper
					label={
						policy.retentionCount === 0
							? 'Keep all backups'
							: `Keep ${policy.retentionCount} backups`
					}
					value={policy.retentionCount}
					min={0}
					max={3650}
					onValueChange={(retentionCount) => model.update(policy.id, { retentionCount })}
				/>
				<Toggle
					label="Local Storage"
					isOn={policy.localEnabled}
					onIsOnChange={(localEnabled) => model.update(policy.id, { localEnabled })}
				/>
				{model.destinations.length > 0 || policy.s3Enabled ? (
					<Toggle
						label="S3 Storage"
						isOn={policy.s3Enabled}
						onIsOnChange={(s3Enabled) => model.update(policy.id, { s3Enabled })}
					/>
				) : null}
				{policy.s3Enabled ? (
					<BackupDestinationPicker
						selection={policy.s3DestinationId}
						onSelectionChange={(s3DestinationId) => model.update(policy.id, { s3DestinationId })}
						destinations={model.destinations}
					/>
				) : null}
				<Toggle
					label="Stop Containers"
					isOn={policy.stopContainers}
					onIsOnChange={(stopContainers) => model.update(policy.id, { stopContainers })}
				/>
			</Section>
			{model.volumes.length > 0 ? (
				<Section title="Volume Data">
					<ProjectVolumeChecklist
						volumes={model.volumes}
						isChecked={(volume) => model.isVolumeChecked(policy, volume)}
						isSelectable={projectVolumeSelectable}
						onChange={(volume, checked) => model.setVolumeChecked(policy, volume, checked)}
						note={backupNote}
					/>
				</Section>
			) : null}
			<Section>
				<Button
					label="Remove Schedule"
					role="destructive"
					onPress={() => model.remove(policy.id)}
				/>
			</Section>
		</>
	);
}

export function ProjectBackupPoliciesScreen() {
	const model = useProjectBackupPolicies();
	const accent = useAccentColor();

	return (
		<>
			<Stack.Screen options={{ title: 'Backup Schedules', headerLargeTitleEnabled: false }} />
			{model.canEdit ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						variant="plain"
						style={{ fontWeight: '600' }}
						disabled={!model.canSave}
						onPress={model.save}
					>
						Save
					</Stack.Toolbar.Button>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				<Form modifiers={[disabled(model.busy || !model.canEdit)]}>
					{model.errorMessage !== undefined ? (
						<Section>
							<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
						</Section>
					) : null}
					{model.isLoading ? <ProgressView /> : null}
					{model.policies.map((policy) => (
						<PolicySection key={policy.id} model={model} policy={policy} />
					))}
					{model.ready ? (
						<Section>
							<Button label="Add Schedule" systemImage="plus" onPress={model.add} />
						</Section>
					) : null}
				</Form>
			</Host>
		</>
	);
}
