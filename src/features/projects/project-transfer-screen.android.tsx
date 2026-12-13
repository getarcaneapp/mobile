import { Stack } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View, type ColorValue } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormPicker } from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import {
	M3Section,
	M3TextField,
	SwitchRow,
	TextButtonRow
} from '@/features/containers/android-material';
import { AndroidToolbar } from '@/features/containers/android-toolbar';
import { MaterialSegmentedButtons } from '@/features/images/security/material-segmented';

import { transferModeOptions } from './project-transfer-model';
import {
	useProjectTransfer,
	type ProjectTransferModel,
	type TransferCheckRow
} from './use-project-transfer';

function MessageRow({ icon, color, text }: { icon?: string; color?: ColorValue; text: string }) {
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 12,
				minHeight: 48,
				paddingHorizontal: 16,
				paddingVertical: 10
			}}
		>
			{icon ? <Icon name={icon} size={20} color={color ?? colors.secondaryLabel} /> : null}
			<Text style={[m3Type.bodyMedium, { flex: 1, color: color ?? colors.secondaryLabel }]}>
				{text}
			</Text>
		</View>
	);
}

function CheckRow({ model, row }: { model: ProjectTransferModel; row: TransferCheckRow }) {
	const resource = row.resource;
	const tint = row.isError ? m3.error : systemColors.orange;
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 12,
				minHeight: 56,
				paddingLeft: 16,
				paddingRight: resource ? 0 : 16,
				paddingVertical: 8
			}}
		>
			<Icon
				name={row.isError ? 'xmark.octagon.fill' : 'exclamationmark.triangle.fill'}
				size={20}
				color={tint}
			/>
			<Text style={[m3Type.bodyMedium, { flex: 1, color: colors.label }]}>{row.check.message}</Text>
			{resource !== undefined ? (
				model.creatingResource === resource.name ? (
					<ActivityIndicator size="small" color={m3.primary} style={{ marginRight: 16 }} />
				) : (
					<TextButtonRow
						title="Create"
						onPress={() => model.createResource(resource)}
						disabled={model.creatingResource !== undefined}
					/>
				)
			) : null}
		</View>
	);
}

function PreflightSections({ model }: { model: ProjectTransferModel }) {
	if (model.isUnsupported) {
		return (
			<M3Section>
				<MessageRow text="Copy and move are not available on this server." />
			</M3Section>
		);
	}
	if (model.isLoading) {
		return (
			<M3Section>
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 12,
						minHeight: 48,
						paddingHorizontal: 16
					}}
				>
					<ActivityIndicator size="small" color={m3.primary} />
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>Checking…</Text>
				</View>
			</M3Section>
		);
	}
	if (model.errorMessage !== undefined) {
		return (
			<M3Section>
				<MessageRow
					icon="exclamationmark.triangle.fill"
					color={m3.error}
					text={model.errorMessage}
				/>
			</M3Section>
		);
	}
	if (model.summary === undefined) return null;
	return (
		<>
			<M3Section title="Summary">
				<MessageRow text={model.summary} />
				{model.volumes.map((volume) => (
					<View key={volume.key} style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
						<Text
							selectable
							style={[m3Type.bodySmall, { color: colors.label, fontFamily: monoFamily }]}
						>
							{`${volume.sourceName} → ${volume.targetName}`}
						</Text>
					</View>
				))}
				{model.volumeDataSkipped ? <MessageRow text="Volume data will not be copied." /> : null}
				{model.mode === 'move' ? (
					<MessageRow text="The source project is stopped after the target starts, and its files and volumes are kept on the source." />
				) : null}
			</M3Section>
			{model.checks.length > 0 ? (
				<M3Section title="Checks">
					{model.checks.map((row) => (
						<CheckRow key={row.id} model={model} row={row} />
					))}
				</M3Section>
			) : null}
		</>
	);
}

export function ProjectTransferScreen() {
	const model = useProjectTransfer();
	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: 'Copy or Move' }} />
			<AndroidToolbar
				placement="left"
				items={[
					{ kind: 'button', id: 'cancel', icon: 'xmark', label: 'Cancel', onPress: model.cancel }
				]}
			/>
			<AndroidToolbar
				items={[
					model.isSubmitting
						? { kind: 'spinner', id: 'submit', label: model.submitTitle }
						: {
								kind: 'button',
								id: 'submit',
								icon: 'checkmark',
								label: model.submitTitle,
								disabled: !model.canSubmit,
								onPress: model.submit
							}
				]}
			/>
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 32 }}
				keyboardShouldPersistTaps="handled"
			>
				<View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
					<MaterialSegmentedButtons
						options={transferModeOptions}
						selection={model.mode}
						onSelect={model.setMode}
					/>
				</View>
				<M3Section title="Destination">
					<FormPicker
						title="Environment"
						selection={model.targetID}
						onSelectionChange={model.setTargetID}
						options={model.targets.map((target) => ({ label: target.name, value: target.id }))}
					/>
					<M3TextField label="Project Name" value={model.name} onChangeText={model.setName} />
				</M3Section>
				<M3Section
					title="Options"
					footer="The source project is stopped while volume data is copied."
				>
					<SwitchRow
						title="Include Volume Data"
						value={model.includeVolumes}
						onValueChange={model.setIncludeVolumes}
					/>
					<SwitchRow title="Start on Target" value={model.start} onValueChange={model.setStart} />
				</M3Section>
				<PreflightSections model={model} />
			</ScrollView>
		</View>
	);
}
