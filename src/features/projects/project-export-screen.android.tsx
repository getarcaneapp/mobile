import { ActivityIndicator, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';

import { M3Section, SwitchRow, TextButtonRow } from '@/features/containers/android-material';
import { AndroidErrorText, AndroidFormScreen } from '@/features/settings/backups/backup-android';
import { TextRow } from '@/features/volumes/android-rows';

import { projectVolumeNote } from './project-backup-model';
import { ProjectVolumeChecklist } from './project-volume-checklist';
import { useProjectExport } from './use-project-export';

const exportNote = (volume: Parameters<typeof projectVolumeNote>[0]) =>
	projectVolumeNote(volume, 'export');

export function ProjectExportScreen() {
	const model = useProjectExport();
	return (
		<AndroidFormScreen
			title="Export Project"
			cancel={model.cancel}
			confirm={{ label: 'Export', disabled: !model.canExport, onPress: model.export }}
		>
			<AndroidErrorText message={model.loadError} />
			<AndroidErrorText message={model.errorMessage} />
			{model.isLoading ? (
				<View style={{ padding: 24, alignItems: 'center' }}>
					<ArcaneLoadingView />
				</View>
			) : null}
			{!model.isLoading && model.loadError === undefined && model.volumes.length === 0 ? (
				<M3Section>
					<TextRow
						text="This project has no volumes, so only its files are exported."
						color={colors.secondaryLabel}
					/>
				</M3Section>
			) : null}
			{model.volumes.length > 0 ? (
				<M3Section
					title="Volume Data"
					footer={
						model.canBackupVolumes
							? undefined
							: 'Exporting volume data requires permission to back up volumes.'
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
				</M3Section>
			) : null}
			{model.showsStop ? (
				<M3Section
					footer={
						model.canStop
							? 'The project starts again once its volumes are exported.'
							: 'Stopping the project requires permission to stop and deploy it.'
					}
				>
					<SwitchRow
						title="Stop Project During Export"
						value={model.stopProject}
						onValueChange={model.setStopProject}
						disabled={!model.canStop || model.working}
					/>
				</M3Section>
			) : null}
			{model.statusText !== undefined ? (
				<M3Section>
					<View
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 16,
							minHeight: 56,
							paddingHorizontal: 16
						}}
					>
						<ActivityIndicator color={m3.primary} />
						<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, flex: 1 }]}>
							{model.statusText}
						</Text>
					</View>
				</M3Section>
			) : null}
			{model.archiveName !== undefined ? (
				<M3Section>
					<TextButtonRow title={`Share ${model.archiveName}`} onPress={model.share} />
				</M3Section>
			) : null}
		</AndroidFormScreen>
	);
}
