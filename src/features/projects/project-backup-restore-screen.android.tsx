import { FormTextField } from '@/ui/components/form-fields';

import { M3Section, SwitchRow } from '@/features/containers/android-material';
import { AndroidErrorText, AndroidFormScreen } from '@/features/settings/backups/backup-android';

import { ProjectVolumeChecklist } from './project-volume-checklist';
import { useProjectBackupRestore } from './use-project-backup-restore';

export function ProjectBackupRestoreScreen() {
	const model = useProjectBackupRestore();
	if (!model.available) return null;
	return (
		<AndroidFormScreen
			title={model.title}
			cancel={model.cancel}
			disabled={model.busy}
			confirm={{ label: 'Restore', disabled: !model.canSubmit, onPress: model.submit }}
		>
			<AndroidErrorText message={model.errorMessage} />
			{model.isNew ? (
				<M3Section>
					<FormTextField
						title="Project name"
						placeholder="Name"
						text={model.name}
						onChangeText={model.setName}
						autocapitalization="never"
						autocorrectionDisabled
					/>
				</M3Section>
			) : null}
			<M3Section
				title="Restore"
				footer={
					model.isNew
						? undefined
						: "Restored data replaces the project's current files and volume contents."
				}
			>
				<SwitchRow
					title="Project Files"
					value={model.files}
					onValueChange={model.setFiles}
					disabled={model.isNew || !model.backupFiles || !model.canRestoreFiles}
				/>
				<ProjectVolumeChecklist
					volumes={model.volumes}
					isChecked={model.isChecked}
					onChange={model.setChecked}
					note={model.volumeNote}
					disabled={model.busy}
				/>
			</M3Section>
			{model.showsRedeploy ? (
				<M3Section>
					<SwitchRow
						title="Redeploy After Restore"
						value={model.redeploy}
						onValueChange={model.setRedeploy}
					/>
				</M3Section>
			) : null}
			{model.showsShareExternal ? (
				<M3Section footer="External volumes you do not restore and bind mounts into the original project keep pointing at the original project's data.">
					<SwitchRow
						title="Share Data with Original Project"
						value={model.shareExternal}
						onValueChange={model.setShareExternal}
					/>
				</M3Section>
			) : null}
			{model.isNew ? (
				<M3Section>
					<SwitchRow
						title="Start After Restore"
						value={model.start}
						onValueChange={model.setStart}
						disabled={!model.canStart}
					/>
				</M3Section>
			) : null}
		</AndroidFormScreen>
	);
}
