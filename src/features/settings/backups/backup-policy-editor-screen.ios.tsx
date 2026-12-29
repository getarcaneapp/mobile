import { AdvancedGate } from '@/features/navigation/advanced-gate';
import { Button, Section, Toggle } from '@expo/ui/swift-ui';

import { FormNumberField, FormPicker, FormTextField } from '@/ui/components/form-fields';
import { boundedNumber } from '@/ui/components/form-fields.types';

import { BackupFormChrome } from './backup-form-chrome';
import { BackupDestinationPicker } from './backup-forms-screens';
import { usePolicyEditorParam } from './backup-routes';
import { policyVolumeSelectionOptions, useBackupPolicyEditor } from './use-backup-policy-editor';

function BackupPolicyEditorScreenContent() {
	const model = useBackupPolicyEditor(usePolicyEditorParam());
	return (
		<BackupFormChrome
			error={model.formError}
			title="Backup Policies"
			presentation="push"
			disabled={model.busy}
			confirm={{ label: 'Save', disabled: model.saveDisabled, onPress: model.save }}
		>
			{model.policies.map((policy) => {
				const set = (patch: Parameters<typeof model.update>[1]) => model.update(policy.id, patch);
				return (
					<Section key={policy.id} title="Policy">
						<Toggle
							label="Enabled"
							isOn={policy.enabled}
							onIsOnChange={(enabled) => set({ enabled })}
						/>
						<FormTextField
							title="Cron schedule"
							placeholder=""
							text={policy.schedule}
							onChangeText={(schedule) => set({ schedule })}
							autocapitalization="never"
							autocorrectionDisabled
						/>
						<FormNumberField
							title="Backups to keep"
							helper={policy.retentionCount === 0 ? 'Keeps all backups' : undefined}
							placeholder="7"
							text={String(policy.retentionCount)}
							onChangeText={(text) => set({ retentionCount: boundedNumber(text, 0, 3650) })}
							minValue={0}
							maxValue={3650}
						/>
						<Toggle
							label="Local storage"
							isOn={policy.localEnabled}
							onIsOnChange={(localEnabled) => set({ localEnabled })}
						/>
						<Toggle
							label="S3 storage"
							isOn={policy.s3Enabled}
							onIsOnChange={(s3Enabled) => set({ s3Enabled })}
						/>
						{policy.s3Enabled ? (
							<BackupDestinationPicker
								selection={policy.s3DestinationId}
								onSelectionChange={(s3DestinationId) => set({ s3DestinationId })}
								destinations={model.destinations}
							/>
						) : null}
						{model.showsStopContainers ? (
							<Toggle
								label="Stop containers during backup"
								isOn={policy.stopContainers}
								onIsOnChange={(stopContainers) => set({ stopContainers })}
							/>
						) : null}
						{model.systemVolumes ? (
							<>
								<FormPicker
									title="Volumes"
									selection={policy.selectionMode}
									onSelectionChange={(selectionMode) => set({ selectionMode })}
									options={policyVolumeSelectionOptions}
								/>
								{policy.selectionMode !== 'all' ? (
									<FormTextField
										title="Volume names, one per line"
										placeholder=""
										text={policy.volumeNames}
										onChangeText={(volumeNames) => set({ volumeNames })}
										autocapitalization="never"
										autocorrectionDisabled
										axis="vertical"
									/>
								) : null}
								<Toggle
									label="Ignore anonymous volumes"
									isOn={policy.ignoreAnonymous}
									onIsOnChange={(ignoreAnonymous) => set({ ignoreAnonymous })}
								/>
							</>
						) : null}
						<Button
							label="Remove policy"
							role="destructive"
							onPress={() => model.remove(policy.id)}
						/>
					</Section>
				);
			})}
			{model.loaded ? <Button label="Add policy" onPress={model.add} /> : null}
		</BackupFormChrome>
	);
}

export function BackupPolicyEditorScreen() {
	return (
		<AdvancedGate>
			<BackupPolicyEditorScreenContent />
		</AdvancedGate>
	);
}
