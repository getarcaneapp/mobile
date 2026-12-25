import { Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormSecureField } from '@/ui/components/form-fields';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListItem } from '@/ui/material/list';

import { M3Section } from '../shared/android-material';
import { AndroidErrorText, AndroidFormScreen } from './backup-android';
import {
	repositoryCheckDetail,
	repositoryCheckKey,
	repositoryCheckStatus,
	repositoryCheckTitle,
	type RecoveryKeyCheckSummary,
	type RecoveryKeyStatusTone
} from './backup-storage';
import { useRecoveryKeyVerify } from './use-recovery-key-verify';

function toneColor(tone: RecoveryKeyStatusTone): string {
	switch (tone) {
		case 'success':
			return systemColors.green;
		case 'danger':
			return systemColors.red;
		case 'warning':
			return systemColors.orange;
		case 'neutral':
			return colors.secondaryLabel as string;
	}
}

function verdictPresentation(summary: RecoveryKeyCheckSummary): { icon: string; color: string } {
	switch (summary.verdict.kind) {
		case 'rejected':
			return { icon: 'xmark.shield.fill', color: systemColors.red };
		case 'opensAll':
			return { icon: 'checkmark.shield.fill', color: systemColors.green };
		case 'empty':
		case 'partial':
			return { icon: 'info.circle', color: colors.secondaryLabel as string };
	}
}

function Notice({ icon, color, message }: { icon: string; color: string; message: string }) {
	return (
		<View
			accessible
			style={{
				flexDirection: 'row',
				alignItems: 'flex-start',
				gap: 12,
				paddingHorizontal: 16,
				paddingVertical: 12
			}}
		>
			<Icon name={icon} size={20} color={color} />
			<Text style={[m3Type.bodyMedium, { color, flex: 1 }]}>{message}</Text>
		</View>
	);
}

export function RecoveryKeyVerifyScreen() {
	const model = useRecoveryKeyVerify();
	const summary = model.summary;
	const verdict = summary ? verdictPresentation(summary) : undefined;
	return (
		<AndroidFormScreen
			title="Verify Recovery Key"
			disabled={model.busy}
			confirm={{ label: 'Verify', disabled: model.verifyDisabled, onPress: model.verify }}
		>
			<M3Section footer={model.footer}>
				<FormSecureField
					title="Recovery key"
					placeholder={model.keyStored ? 'Configured key' : ''}
					text={model.key}
					onChangeText={model.setKey}
				/>
			</M3Section>
			<AndroidErrorText message={model.errorMessage} />
			{summary && verdict ? (
				<M3Section title="Repositories">
					{summary.message !== '' ? (
						<Notice icon={verdict.icon} color={verdict.color} message={summary.message} />
					) : null}
					{summary.unreachableMessage !== undefined ? (
						<Notice
							icon="exclamationmark.triangle.fill"
							color={systemColors.orange}
							message={summary.unreachableMessage}
						/>
					) : null}
					{model.result?.repositories.map((check) => {
						const status = repositoryCheckStatus(check.status);
						return (
							<MaterialListItem
								key={repositoryCheckKey(check)}
								headline={repositoryCheckTitle(check)}
								supporting={repositoryCheckDetail(check)}
								icon={check.destination === 'local' ? 'externaldrive' : 'cloud'}
								trailing={
									<Text style={[m3Type.labelMedium, { color: toneColor(status.tone) }]}>
										{status.title}
									</Text>
								}
							/>
						);
					})}
				</M3Section>
			) : null}
		</AndroidFormScreen>
	);
}
