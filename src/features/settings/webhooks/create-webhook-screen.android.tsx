import { Stack } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialSectionHeader } from '@/ui/material/list';

import { M3Section } from '../shared/android-material';
import { AndroidToolbar } from '../shared/android-toolbar';
import { capitalized } from './use-webhooks';
import { useCreateWebhook, type CreateWebhookModel } from './use-create-webhook';

function LoadingTargets() {
	return (
		<View
			style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 16 }}
		>
			<Text style={[m3Type.bodyLarge, { color: colors.secondaryLabel, flex: 1 }]}>
				Loading targets…
			</Text>
			<ActivityIndicator size="small" />
		</View>
	);
}

function TargetPicker({ model }: { model: CreateWebhookModel }) {
	if (model.loadingTargets) return <LoadingTargets />;
	const select = (title: string, options: { label: string; value: string }[]) => (
		<FormPicker
			title={title}
			selection={model.targetId}
			onSelectionChange={model.setTargetId}
			options={[{ label: 'Select…', value: '' }, ...options]}
		/>
	);
	switch (model.targetType) {
		case 'container':
			return select('Container', model.containerOptions);
		case 'project':
			return select('Project', model.projectOptions);
		case 'gitops':
			return select('GitOps Sync', model.syncOptions);
		case 'updater':
			return null;
	}
}

function TargetCheckRow({
	title,
	checked,
	onToggle
}: {
	title: string;
	checked: boolean;
	onToggle: () => void;
}) {
	return (
		<Pressable
			onPress={onToggle}
			accessibilityRole="checkbox"
			accessibilityState={{ checked }}
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 56,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]} numberOfLines={1}>
				{title}
			</Text>
			<Icon
				name={checked ? 'checkmark.square.fill' : 'square'}
				size={24}
				color={checked ? m3.primary : m3.onSurfaceVariant}
			/>
		</Pressable>
	);
}

function FormHeader({ model }: { model: CreateWebhookModel }) {
	return (
		<View>
			{model.isEditing ? null : (
				<>
					<M3Section
						title="Webhook Details"
						footer="Use a name that explains what this webhook will trigger."
					>
						<FormTextField
							title="Name"
							placeholder="Restart API container"
							text={model.name}
							onChangeText={model.setName}
						/>
					</M3Section>
					<M3Section title="Target">
						<FormPicker
							title="Target Type"
							selection={model.targetType}
							onSelectionChange={model.setTargetType}
							options={model.targetTypes.map((type) => ({ label: type.title, value: type.value }))}
						/>
						<FormPicker
							title="Action"
							selection={model.actionType}
							onSelectionChange={model.setActionType}
							options={model.actions.map((action) => ({
								label: capitalized(action),
								value: action
							}))}
						/>
						{model.needsTargetId && !model.multiTarget ? <TargetPicker model={model} /> : null}
					</M3Section>
				</>
			)}
			{model.errorMessage ? (
				<M3Section>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
						<Icon name="exclamationmark.triangle" size={20} color={systemColors.red} />
						<Text style={[m3Type.bodyMedium, { color: systemColors.red, flex: 1 }]}>
							{model.errorMessage}
						</Text>
					</View>
				</M3Section>
			) : null}
			{model.multiTarget ? (
				<MaterialSectionHeader title={`${model.targetsTitle} (${model.selectedCount})`} />
			) : null}
			{model.multiTarget && model.loadingTargets ? (
				<M3Section>
					<LoadingTargets />
				</M3Section>
			) : null}
		</View>
	);
}

export function CreateWebhookScreen() {
	const model = useCreateWebhook();
	const options = model.multiTarget && !model.loadingTargets ? model.multiOptions : [];
	const entries = options.map((option, index) => ({
		key: option.value,
		type: 'target',
		option,
		grouped: groupPosition(index, options.length)
	}));
	return (
		<>
			<Stack.Screen options={{ title: model.isEditing ? 'Edit Targets' : 'Create Webhook' }} />
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'save',
						icon: 'checkmark',
						label: model.isEditing ? 'Save' : 'Create',
						disabled: model.saveDisabled,
						onPress: model.save
					}
				]}
			/>
			<GroupedFlashList
				data={entries}
				extraData={model.selectedCount}
				renderEntry={(entry) => (
					<>
						{entry.grouped.isFirst ? null : (
							<View style={{ height: 0.5, marginLeft: 16, backgroundColor: colors.separator }} />
						)}
						<TargetCheckRow
							title={entry.option.label}
							checked={entry.option.checked}
							onToggle={() => model.toggleTarget(entry.option.value)}
						/>
					</>
				)}
				header={<FormHeader model={model} />}
				contentContainerStyle={{ paddingBottom: 48 }}
			/>
		</>
	);
}
