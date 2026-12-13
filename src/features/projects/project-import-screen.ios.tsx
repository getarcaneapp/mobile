import { Button, HStack, ProgressView, Section, Text, Toggle } from '@expo/ui/swift-ui';
import { disabled, font, foregroundStyle } from '@expo/ui/swift-ui/modifiers';

import { FormTextField, FormValueRow } from '@/ui/components/form-fields';

import { BackupFormChrome } from '@/features/settings/backups/backup-form-chrome';
import { RedText } from '@/features/settings/backups/backup-rows';

import { useProjectImport } from './use-project-import';

export function ProjectImportScreen() {
	const model = useProjectImport();
	return (
		<BackupFormChrome
			title="Import Project"
			presentation="sheet"
			onCancel={model.cancel}
			confirm={{ label: 'Import', disabled: !model.canSubmit, onPress: model.submit }}
		>
			{model.errorMessage !== undefined ? <RedText>{model.errorMessage}</RedText> : null}
			<Section
				footer={
					<Text>
						Choose a .tar.gz archive exported by Arcane. Volume data in the archive is restored into
						new volumes.
					</Text>
				}
			>
				{model.fileName !== undefined ? (
					<FormValueRow title={model.fileName} value={model.fileSize ?? ''} />
				) : null}
				<Button
					label={model.fileName === undefined ? 'Choose Archive' : 'Choose Another Archive'}
					systemImage="doc.badge.plus"
					onPress={model.pick}
					modifiers={[disabled(model.working)]}
				/>
			</Section>
			<Section>
				<FormTextField
					title="Project name"
					placeholder="Name"
					text={model.name}
					onChangeText={model.setName}
					autocapitalization="never"
					autocorrectionDisabled
				/>
				<Toggle
					label="Start After Import"
					isOn={model.start}
					onIsOnChange={model.setStart}
					modifiers={[disabled(!model.canStart || model.working)]}
				/>
			</Section>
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
		</BackupFormChrome>
	);
}
