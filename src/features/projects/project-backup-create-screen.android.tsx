import { View } from 'react-native';

import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormPicker } from '@/ui/components/form-fields';

import { M3Section, SwitchRow } from '@/features/containers/android-material';
import { AndroidErrorText, AndroidFormScreen } from '@/features/settings/backups/backup-android';
import { TextRow } from '@/features/volumes/android-rows';
import { BackupDestinationPicker } from '@/features/volumes/backup-destination-picker';

import { projectVolumeNote } from './project-backup-model';
import { ProjectVolumeChecklist } from './project-volume-checklist';
import { useProjectBackupCreate } from './use-project-backup-create';

const backupNote = (volume: Parameters<typeof projectVolumeNote>[0]) =>
	projectVolumeNote(volume, 'backup');

export function ProjectBackupCreateScreen() {
	const model = useProjectBackupCreate();
	return (
		<AndroidFormScreen
			title="Back Up Now"
			cancel={model.cancel}
			disabled={model.busy}
			confirm={{ label: 'Back Up', disabled: !model.canSubmit, onPress: model.submit }}
		>
			<AndroidErrorText message={model.errorMessage} />
			{model.isLoading ? (
				<View style={{ padding: 24, alignItems: 'center' }}>
					<ArcaneLoadingView />
				</View>
			) : null}
			{!model.isLoading && model.volumes.length === 0 && model.errorMessage === undefined ? (
				<M3Section>
					<TextRow
						text="This project has no volumes; only its files are backed up."
						color={colors.secondaryLabel}
					/>
				</M3Section>
			) : null}
			{model.volumes.length > 0 ? (
				<M3Section title="Volume Data">
					<ProjectVolumeChecklist
						volumes={model.volumes}
						isChecked={model.isChecked}
						isSelectable={model.isSelectable}
						onChange={model.setChecked}
						note={backupNote}
						disabled={model.busy}
					/>
				</M3Section>
			) : null}
			{!model.isLoading ? (
				<M3Section footer="Other containers keep running; this project's containers start again after the snapshot.">
					<SwitchRow
						title="Stop Containers"
						value={model.stopContainers}
						onValueChange={model.setStopContainers}
					/>
				</M3Section>
			) : null}
			{!model.isLoading && model.storageOptions.length > 1 ? (
				<M3Section>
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
				</M3Section>
			) : null}
		</AndroidFormScreen>
	);
}
