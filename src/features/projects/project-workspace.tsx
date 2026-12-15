import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { HostMetricsScreen } from '@/features/metrics/host-metrics-screen';
import { colors } from '@/theme/colors';
import { ScrollableTabBar } from '@/ui/components/scrollable-tab-bar';
import { ProjectBackupsScreen, ProjectBackupPicker } from './project-backups-screen';
import { ProjectGitBackup } from './project-git-backup';
import { EmbeddedProjectLogs } from './project-logs';
import type { ProjectDetailModel } from './use-project-detail';

export type BackupPickerProps = {
	title: string;
	selection: 'snapshots' | 'git';
	onSelect: (value: 'snapshots' | 'git') => void;
};

function Backups({ model }: { model: ProjectDetailModel }) {
	const [selection, setSelection] = useState<BackupPickerProps['selection']>('snapshots');
	const { supportsBackups, gitTitle } = model;
	return (
		<>
			{supportsBackups && gitTitle ? (
				<ProjectBackupPicker title={gitTitle} selection={selection} onSelect={setSelection} />
			) : null}
			{gitTitle && (!supportsBackups || selection === 'git') ? (
				<ProjectGitBackup project={model.currentProject} environmentID={model.environmentID} />
			) : (
				<ProjectBackupsScreen embedded />
			)}
		</>
	);
}

export function ProjectWorkspace({
	model,
	wide,
	children
}: {
	model: ProjectDetailModel;
	wide: boolean;
	children: ReactNode;
}) {
	const section = model.workspaceSection;
	const logs = (
		<EmbeddedProjectLogs
			environmentID={model.environmentID}
			projectID={model.projectID}
			title={model.displayName}
			onExpand={model.openLogsFullScreen}
		/>
	);
	const split = wide && model.canReadLogs && section === 'services';
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<ScrollableTabBar
				selection={section}
				onSelectionChange={model.setWorkspaceSection}
				options={model.workspaceSections}
				accessibilityLabel="Project workspace sections"
			/>
			{section === 'metrics' ? (
				<HostMetricsScreen
					project={{ environmentID: model.environmentID, projectID: model.projectID }}
				/>
			) : section === 'backups' ? (
				<Backups model={model} />
			) : section === 'logs' ? (
				logs
			) : split ? (
				<View style={{ flex: 1, flexDirection: 'row' }}>
					<View style={{ flex: 1 }}>{children}</View>
					<View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.separator }} />
					<View style={{ flex: 1 }}>{logs}</View>
				</View>
			) : (
				children
			)}
		</View>
	);
}
