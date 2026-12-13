import { ProgressView, Section, Text, Toggle } from '@expo/ui/swift-ui';

import { FormPicker } from '@/ui/components/form-fields';

import { BackupFormChrome } from '@/features/settings/backups/backup-form-chrome';
import { RedText } from '@/features/settings/backups/backup-rows';
import { BackupDestinationPicker } from '@/features/volumes/backup-destination-picker';

import { projectVolumeNote } from './project-backup-model';
import { ProjectVolumeChecklist } from './project-volume-checklist';
import { useProjectBackupCreate } from './use-project-backup-create';

const backupNote = (volume: Parameters<typeof projectVolumeNote>[0]) =>
	projectVolumeNote(volume, 'backup');

export function ProjectBackupCreateScreen() {
	const model = useProjectBackupCreate();
	return (
		<BackupFormChrome
			title="Back Up Now"
			presentation="sheet"
			disabled={model.busy}
			onCancel={model.cancel}
			confirm={{ label: 'Back Up', disabled: !model.canSubmit, onPress: model.submit }}
		>
			{model.errorMessage !== undefined ? <RedText>{model.errorMessage}</RedText> : null}
			{model.isLoading ? <ProgressView /> : null}
			{!model.isLoading && model.volumes.length === 0 && model.errorMessage === undefined ? (
				<Section>
					<Text>This project has no volumes; only its files are backed up.</Text>
				</Section>
			) : null}
			{model.volumes.length > 0 ? (
				<Section title="Volume Data">
					<ProjectVolumeChecklist
						volumes={model.volumes}
						isChecked={model.isChecked}
						isSelectable={model.isSelectable}
						onChange={model.setChecked}
						note={backupNote}
						disabled={model.busy}
					/>
				</Section>
			) : null}
			{!model.isLoading ? (
				<Section
					footer={
						<Text>
							Other containers keep running; this project's containers start again after the
							snapshot.
						</Text>
					}
				>
					<Toggle
						label="Stop Containers"
						isOn={model.stopContainers}
						onIsOnChange={model.setStopContainers}
					/>
				</Section>
			) : null}
			{!model.isLoading && model.storageOptions.length > 1 ? (
				<Section>
					<FormPicker
						title="Storage"
						selection={model.destination}
						onSelectionChange={model.setDestination}
						options={model.storageOptions}
					/>
					{model.needsS3 ? (
						<BackupDestinationPicker
							selection={model.s3ID}
							onSelectionChange={model.setS3ID}
							destinations={model.destinations}
						/>
					) : null}
				</Section>
			) : null}
		</BackupFormChrome>
	);
}
