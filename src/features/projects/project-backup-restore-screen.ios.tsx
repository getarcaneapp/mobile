import { Section, Text, Toggle } from '@expo/ui/swift-ui';
import { disabled } from '@expo/ui/swift-ui/modifiers';

import { FormTextField } from '@/ui/components/form-fields';

import { BackupFormChrome } from '@/features/settings/backups/backup-form-chrome';
import { RedText } from '@/features/settings/backups/backup-rows';

import { ProjectVolumeChecklist } from './project-volume-checklist';
import { useProjectBackupRestore } from './use-project-backup-restore';

export function ProjectBackupRestoreScreen() {
	const model = useProjectBackupRestore();
	if (!model.available) return null;
	return (
		<BackupFormChrome
			title={model.title}
			presentation="sheet"
			disabled={model.busy}
			onCancel={model.cancel}
			confirm={{ label: 'Restore', disabled: !model.canSubmit, onPress: model.submit }}
		>
			{model.errorMessage !== undefined ? <RedText>{model.errorMessage}</RedText> : null}
			{model.isNew ? (
				<Section>
					<FormTextField
						title="Project name"
						placeholder="Name"
						text={model.name}
						onChangeText={model.setName}
						autocapitalization="never"
						autocorrectionDisabled
					/>
				</Section>
			) : null}
			<Section
				title="Restore"
				footer={
					model.isNew ? undefined : (
						<Text>Restored data replaces the project's current files and volume contents.</Text>
					)
				}
			>
				<Toggle
					label="Project Files"
					isOn={model.files}
					onIsOnChange={model.setFiles}
					modifiers={[disabled(model.isNew || !model.backupFiles || !model.canRestoreFiles)]}
				/>
				<ProjectVolumeChecklist
					volumes={model.volumes}
					isChecked={model.isChecked}
					onChange={model.setChecked}
					note={model.volumeNote}
					disabled={model.busy}
				/>
			</Section>
			{model.showsRedeploy ? (
				<Section>
					<Toggle
						label="Redeploy After Restore"
						isOn={model.redeploy}
						onIsOnChange={model.setRedeploy}
					/>
				</Section>
			) : null}
			{model.showsShareExternal ? (
				<Section
					footer={
						<Text>
							External volumes you do not restore and bind mounts into the original project keep
							pointing at the original project's data.
						</Text>
					}
				>
					<Toggle
						label="Share Data with Original Project"
						isOn={model.shareExternal}
						onIsOnChange={model.setShareExternal}
					/>
				</Section>
			) : null}
			{model.isNew ? (
				<Section>
					<Toggle
						label="Start After Restore"
						isOn={model.start}
						onIsOnChange={model.setStart}
						modifiers={[disabled(!model.canStart)]}
					/>
				</Section>
			) : null}
		</BackupFormChrome>
	);
}
