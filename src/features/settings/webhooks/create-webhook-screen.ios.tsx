import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import {
	Button,
	Form,
	HStack,
	Label,
	List,
	NavigationStack,
	Picker,
	ProgressView,
	Section,
	Spacer,
	Text,
	Toolbar,
	ToolbarItem
} from '@expo/ui/swift-ui';
import {
	buttonStyle,
	contentShape,
	disabled,
	foregroundStyle,
	navigationBarTitleDisplayMode,
	navigationTitle,
	scaleEffect,
	shapes,
	tag,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { colors, systemColors } from '@/theme/colors';
import { FormTextField } from '@/ui/components/form-fields';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { Image } from '@/ui/components/swiftui-image';
import { ToastHost } from '@/ui/toast';

import { capitalized } from './use-webhooks';
import { useCreateWebhook, type CreateWebhookModel } from './use-create-webhook';
import type { WebhookActionType, WebhookTargetType } from './webhook-models';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

function SelectPicker({
	label,
	model,
	options
}: {
	label: string;
	model: CreateWebhookModel;
	options: { label: string; value: string }[];
}) {
	return (
		<Picker
			label={label}
			selection={model.targetId}
			modifiers={[tint(colors.secondaryLabel)]}
			onSelectionChange={(value: string) => model.setTargetId(value)}
		>
			<Text modifiers={[tag('')]}>Select…</Text>
			{options.map((option) => (
				<Text key={option.value} modifiers={[tag(option.value)]}>
					{option.label}
				</Text>
			))}
		</Picker>
	);
}

function LoadingTargets() {
	return (
		<HStack>
			<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
				Loading targets…
			</Text>
			<Spacer />
			<ProgressView modifiers={[scaleEffect(0.7)]} />
		</HStack>
	);
}

function TargetCheckRow({
	title,
	checked,
	accent,
	onToggle
}: {
	title: string;
	checked: boolean;
	accent: string;
	onToggle: () => void;
}) {
	return (
		<Button onPress={onToggle} modifiers={[buttonStyle('plain')]}>
			<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
				<Text>{title}</Text>
				<Spacer />
				{checked ? <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} /> : null}
			</HStack>
		</Button>
	);
}

function MultiTargetSection({ model }: { model: CreateWebhookModel }) {
	const accent = useAccentColor();
	return (
		<Section header={<Text>{`${model.targetsTitle} (${model.selectedCount})`}</Text>}>
			{model.loadingTargets ? (
				<LoadingTargets />
			) : (
				<List.ForEach data={model.multiOptions} keyExtractor={stableItemKey} estimatedItemSize={44}>
					{({ item }) => (
						<TargetCheckRow
							title={item.label}
							checked={item.checked}
							accent={accent}
							onToggle={() => model.toggleTarget(item.value)}
						/>
					)}
				</List.ForEach>
			)}
		</Section>
	);
}

function TargetPicker({ model }: { model: CreateWebhookModel }) {
	if (model.loadingTargets) return <LoadingTargets />;
	switch (model.targetType) {
		case 'container':
			return <SelectPicker label="Container" model={model} options={model.containerOptions} />;
		case 'project':
			return <SelectPicker label="Project" model={model} options={model.projectOptions} />;
		case 'gitops':
			return <SelectPicker label="GitOps Sync" model={model} options={model.syncOptions} />;
		case 'updater':
			return null;
	}
}

export function CreateWebhookScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useCreateWebhook();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle(model.isEditing ? 'Edit Targets' : 'Create Webhook'),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							{model.isEditing ? null : (
								<Section
									header={<Text>Webhook Details</Text>}
									footer={<Text>Use a name that explains what this webhook will trigger.</Text>}
								>
									<FormTextField
										title="Name"
										placeholder="Restart API container"
										text={model.name}
										onChangeText={model.setName}
									/>
								</Section>
							)}
							{model.isEditing ? null : (
								<Section title="Target">
									<Picker
										label="Target Type"
										selection={model.targetType}
										modifiers={[tint(colors.secondaryLabel)]}
										onSelectionChange={(value: WebhookTargetType) => model.setTargetType(value)}
									>
										{model.targetTypes.map((type) => (
											<Text key={type.value} modifiers={[tag(type.value)]}>
												{type.title}
											</Text>
										))}
									</Picker>
									<Picker
										label="Action"
										selection={model.actionType}
										modifiers={[tint(colors.secondaryLabel)]}
										onSelectionChange={(value: WebhookActionType) => model.setActionType(value)}
									>
										{model.actions.map((action) => (
											<Text key={action} modifiers={[tag(action)]}>
												{capitalized(action)}
											</Text>
										))}
									</Picker>
									{model.needsTargetId && !model.multiTarget ? (
										<TargetPicker model={model} />
									) : null}
								</Section>
							)}
							{model.multiTarget ? <MultiTargetSection model={model} /> : null}
							{model.errorMessage ? (
								<Section>
									<Label
										title={model.errorMessage}
										systemImage="exclamationmark.triangle"
										modifiers={[foregroundStyle(systemColors.red)]}
									/>
								</Section>
							) : null}
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label={model.isEditing ? 'Save' : 'Create'}
									onPress={model.save}
									modifiers={[disabled(model.saveDisabled), ...toolbarSymbol]}
								/>
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
