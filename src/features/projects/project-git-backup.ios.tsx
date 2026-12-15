import { Button, List, Text, VStack } from '@expo/ui/swift-ui';
import { disabled, font, foregroundStyle, listStyle } from '@expo/ui/swift-ui/modifiers';

import { StableSectionedList } from '@/ui/components/stable-sectioned-list';
import { Host } from '@/ui/host';

import type { ProjectGitBackupProps } from './project-git-backup-model';
import { useProjectGitBackup } from './use-project-git-backup';

export function ProjectGitBackup(props: ProjectGitBackupProps) {
	const { sections, busy } = useProjectGitBackup(props);
	return (
		<Host style={{ flex: 1 }}>
			<List modifiers={[listStyle('insetGrouped')]}>
				<StableSectionedList
					sections={sections}
					estimatedItemSize={58}
					renderRow={(row) =>
						row.action ? (
							<Button
								label={row.title}
								role={row.destructive ? 'destructive' : undefined}
								onPress={row.action}
								modifiers={[disabled(busy)]}
							/>
						) : (
							<VStack alignment="leading" spacing={3}>
								<Text>{row.title}</Text>
								{row.value ? (
									<Text
										modifiers={[
											font({ textStyle: 'subheadline' }),
											foregroundStyle({ type: 'hierarchical', style: 'secondary' })
										]}
									>
										{row.value}
									</Text>
								) : null}
							</VStack>
						)
					}
				/>
			</List>
		</Host>
	);
}
