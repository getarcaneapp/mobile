import { HStack, Label, Section, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityElement, font, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';

import type { BackupRepositoryKeyCheck } from '@/sdk/models/backup/SystemBackupRecoveryKeyCheck';
import { systemColors } from '@/theme/colors';
import { FormSecureField } from '@/ui/components/form-fields';
import { Image } from '@/ui/components/swiftui-image';

import { BackupFormChrome } from './backup-form-chrome';
import { RedText } from './backup-rows';
import {
	repositoryCheckDetail,
	repositoryCheckKey,
	repositoryCheckStatus,
	repositoryCheckTitle,
	type RecoveryKeyCheckSummary,
	type RecoveryKeyStatusTone
} from './backup-storage';
import { useRecoveryKeyVerify } from './use-recovery-key-verify';

function toneColor(tone: RecoveryKeyStatusTone): string | undefined {
	switch (tone) {
		case 'success':
			return systemColors.green;
		case 'danger':
			return systemColors.red;
		case 'warning':
			return systemColors.orange;
		case 'neutral':
			return undefined;
	}
}

function verdictPresentation(summary: RecoveryKeyCheckSummary): {
	icon: SFSymbol;
	color: string | undefined;
} {
	switch (summary.verdict.kind) {
		case 'rejected':
			return { icon: 'xmark.shield.fill', color: systemColors.red };
		case 'opensAll':
			return { icon: 'checkmark.shield.fill', color: systemColors.green };
		case 'empty':
		case 'partial':
			return { icon: 'info.circle', color: undefined };
	}
}

function RepositoryRow({ check }: { check: BackupRepositoryKeyCheck }) {
	const status = repositoryCheckStatus(check.status);
	const color = toneColor(status.tone);
	return (
		<HStack spacing={12} modifiers={[accessibilityElement('combine')]}>
			<Image
				systemName={check.destination === 'local' ? 'externaldrive' : 'cloud'}
				modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}
			/>
			<VStack alignment="leading" spacing={2}>
				<Text>{repositoryCheckTitle(check)}</Text>
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				>
					{repositoryCheckDetail(check)}
				</Text>
			</VStack>
			<Spacer />
			<Text
				modifiers={[
					font({ textStyle: 'caption', weight: 'semibold' }),
					foregroundStyle(color ?? { type: 'hierarchical', style: 'secondary' })
				]}
			>
				{status.title}
			</Text>
		</HStack>
	);
}

export function RecoveryKeyVerifyScreen() {
	const model = useRecoveryKeyVerify();
	const summary = model.summary;
	const verdict = summary ? verdictPresentation(summary) : undefined;
	return (
		<BackupFormChrome
			title="Verify Recovery Key"
			presentation="push"
			disabled={model.busy}
			confirm={{ label: 'Verify', disabled: model.verifyDisabled, onPress: model.verify }}
		>
			<Section footer={<Text>{model.footer}</Text>}>
				<FormSecureField
					title="Recovery key"
					placeholder={model.keyStored ? 'Configured key' : ''}
					text={model.key}
					onChangeText={model.setKey}
				/>
			</Section>
			{model.errorMessage !== undefined ? (
				<Section>
					<RedText>{model.errorMessage}</RedText>
				</Section>
			) : null}
			{summary && verdict ? (
				<Section title="Repositories">
					{summary.message !== '' ? (
						<Label
							title={summary.message}
							systemImage={verdict.icon}
							modifiers={[
								foregroundStyle(verdict.color ?? { type: 'hierarchical', style: 'secondary' })
							]}
						/>
					) : null}
					{summary.unreachableMessage !== undefined ? (
						<Label
							title={summary.unreachableMessage}
							systemImage="exclamationmark.triangle.fill"
							modifiers={[foregroundStyle(systemColors.orange)]}
						/>
					) : null}
					{model.result?.repositories.map((check) => (
						<RepositoryRow key={repositoryCheckKey(check)} check={check} />
					))}
				</Section>
			) : null}
		</BackupFormChrome>
	);
}
