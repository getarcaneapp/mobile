import { Button, HStack, ProgressView, Section, Text, Toggle } from '@expo/ui/swift-ui';
import { disabled, font, foregroundStyle } from '@expo/ui/swift-ui/modifiers';

import { BackupFormChrome } from '@/features/settings/backups/backup-form-chrome';
import { RedText } from '@/features/settings/backups/backup-rows';

import { projectVolumeNote } from './project-backup-model';
import { ProjectVolumeChecklist } from './project-volume-checklist';
import { useProjectExport } from './use-project-export';

const exportNote = (volume: Parameters<typeof projectVolumeNote>[0]) =>
	projectVolumeNote(volume, 'export');

export function ProjectExportScreen() {
	const model = useProjectExport();
	return (
		<BackupFormChrome
			title="Export Project"
			presentation="sheet"
			onCancel={model.cancel}
			confirm={{ label: 'Export', disabled: !model.canExport, onPress: model.export }}
		>
			{model.loadError !== undefined ? <RedText>{model.loadError}</RedText> : null}
			{model.errorMessage !== undefined ? <RedText>{model.errorMessage}</RedText> : null}
			{model.isLoading ? <ProgressView /> : null}
			{!model.isLoading && model.loadError === undefined && model.volumes.length === 0 ? (
				<Section>
					<Text>This project has no volumes, so only its files are exported.</Text>
				</Section>
			) : null}
			{model.volumes.length > 0 ? (
				<Section
					title="Volume Data"
					footer={
						model.canBackupVolumes ? undefined : (
							<Text>Exporting volume data requires permission to back up volumes.</Text>
						)
					}
				>
					<ProjectVolumeChecklist
						volumes={model.volumes}
						isChecked={model.isChecked}
						isSelectable={model.isSelectable}
						onChange={model.setChecked}
						note={exportNote}
						disabled={model.working}
					/>
				</Section>
			) : null}
			{model.showsStop ? (
				<Section
					footer={
						<Text>
							{model.canStop
								? 'The project starts again once its volumes are exported.'
								: 'Stopping the project requires permission to stop and deploy it.'}
						</Text>
					}
				>
					<Toggle
						label="Stop Project During Export"
						isOn={model.stopProject}
						onIsOnChange={model.setStopProject}
						modifiers={[disabled(!model.canStop || model.working)]}
					/>
				</Section>
			) : null}
			{model.statusText !== undefined ? (
				<Section>
					<HStack spacing={10}>
						<ProgressView />
						<Text
							modifiers={[
								font({ textStyle: 'callout' }),
								foregroundStyle({ type: 'hierarchical', style: 'secondary' })
							]}
						>
							{model.statusText}
						</Text>
					</HStack>
				</Section>
			) : null}
			{model.archiveName !== undefined ? (
				<Section>
					<Button
						label={`Share ${model.archiveName}`}
						systemImage="square.and.arrow.up"
						onPress={model.share}
					/>
				</Section>
			) : null}
		</BackupFormChrome>
	);
}
