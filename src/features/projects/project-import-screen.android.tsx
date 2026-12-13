import { ActivityIndicator, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';

import { M3Section, SwitchRow, TextButtonRow } from '@/features/containers/android-material';
import { AndroidErrorText, AndroidFormScreen } from '@/features/settings/backups/backup-android';

import { useProjectImport } from './use-project-import';

export function ProjectImportScreen() {
	const model = useProjectImport();
	return (
		<AndroidFormScreen
			title="Import Project"
			cancel={model.cancel}
			confirm={{ label: 'Import', disabled: !model.canSubmit, onPress: model.submit }}
		>
			<AndroidErrorText message={model.errorMessage} />
			<M3Section footer="Choose a .tar.gz archive exported by Arcane. Volume data in the archive is restored into new volumes.">
				{model.fileName !== undefined ? (
					<FormValueRow title={model.fileName} value={model.fileSize ?? ''} />
				) : null}
				<TextButtonRow
					title={model.fileName === undefined ? 'Choose Archive' : 'Choose Another Archive'}
					onPress={model.pick}
					disabled={model.working}
				/>
			</M3Section>
			<M3Section>
				<FormTextField
					title="Project name"
					placeholder="Name"
					text={model.name}
					onChangeText={model.setName}
					autocapitalization="never"
					autocorrectionDisabled
				/>
				<SwitchRow
					title="Start After Import"
					value={model.start}
					onValueChange={model.setStart}
					disabled={!model.canStart || model.working}
				/>
			</M3Section>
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
		</AndroidFormScreen>
	);
}
