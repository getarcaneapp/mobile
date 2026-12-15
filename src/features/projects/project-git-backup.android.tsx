import { Text, View } from 'react-native';

import { TextButtonRow } from '@/features/containers/android-material';
import { colors } from '@/theme/colors';
import { m3Type } from '@/ui/components/type-scale';
import { VirtualizedSectionedList } from '@/ui/components/virtualized-sectioned-list';

import type { ProjectGitBackupProps } from './project-git-backup-model';
import { useProjectGitBackup } from './use-project-git-backup';

export function ProjectGitBackup(props: ProjectGitBackupProps) {
	const { sections, busy } = useProjectGitBackup(props);
	return (
		<View style={{ flex: 1 }}>
			<VirtualizedSectionedList
				sections={sections}
				extraData={busy}
				renderRow={(row) =>
					row.action ? (
						<TextButtonRow
							title={row.title}
							destructive={row.destructive}
							onPress={row.action}
							disabled={busy}
						/>
					) : (
						<View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 3 }}>
							<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{row.title}</Text>
							{row.value ? (
								<Text selectable style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
									{row.value}
								</Text>
							) : null}
						</View>
					)
				}
			/>
		</View>
	);
}
