import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import { Button, Form, HStack, Section, Spacer, SwipeActions, Text } from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	shapes,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import type { GroupIdpMapping } from '@/sdk/models/group/Group';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { DisclosureChevron, SettingsRow } from '@/ui/settings-row';

import { ActionErrorAlert } from '../shared/action-error-alert';
import { SettingsSaveBar, SettingsSaveBarSpacer } from '../shared/settings-save-bar';

import { useGroupDetail, type GroupDetailModel } from './use-group-detail';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function NavigationRow({
	title,
	systemImage,
	color,
	value,
	onPress
}: {
	title: string;
	systemImage: string;
	color: string;
	value: string;
	onPress: () => void;
}) {
	return (
		<Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<SettingsRow title={title} systemImage={systemImage} color={color} />
				<Spacer />
				<Text modifiers={[foregroundStyle(secondary)]}>{value}</Text>
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

function MappingRow({ model, mapping }: { model: GroupDetailModel; mapping: GroupIdpMapping }) {
	const row = (
		<HStack>
			<Text>{mapping.claimValue}</Text>
			<Spacer />
			{mapping.source === 'env' ? (
				<Image
					systemName="lock.fill"
					modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}
				/>
			) : null}
		</HStack>
	);
	if (mapping.source === 'env') return row;
	return (
		<SwipeActions>
			{row}
			<SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
				<Button
					label="Remove"
					systemImage="trash"
					onPress={() => model.requestDeleteMapping(mapping)}
					modifiers={[tint(systemColors.red)]}
				/>
			</SwipeActions.Actions>
		</SwipeActions>
	);
}

export function GroupDetailScreen() {
	const model = useGroupDetail();
	const accent = useAccentColor();
	const { group } = model;

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: model.title, headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<FormErrorLayout error={model.formError}>
					<Form>
						<Section title="Group">
							{model.canManage ? (
								<>
									<FormTextField
										title="Name"
										placeholder="Required"
										text={model.name}
										onChangeText={model.setName}
										autocapitalization="words"
									/>
									<FormTextField
										title="Description"
										placeholder="Optional"
										text={model.description}
										onChangeText={model.setDescription}
										axis="vertical"
										lineLimit={{ min: 1, max: 4 }}
									/>
								</>
							) : (
								<>
									<FormValueRow title="Name" value={group?.name ?? ''} />
									{group?.description ? (
										<FormValueRow title="Description" value={group.description} />
									) : null}
								</>
							)}
						</Section>
						<Section title="Access">
							<NavigationRow
								title="Members"
								systemImage="person.2.fill"
								color={systemColors.blue}
								value={String(group?.memberCount ?? 0)}
								onPress={model.openMembers}
							/>
							<NavigationRow
								title="Role Assignments"
								systemImage="person.crop.rectangle.stack"
								color={systemColors.indigo}
								value={String(group?.roleAssignmentCount ?? 0)}
								onPress={model.openRoleAssignments}
							/>
						</Section>
						{model.canManage ? (
							<Section
								header={<Text>Claim Mappings</Text>}
								footer={
									<Text>
										Users whose OIDC or LDAP groups include a mapped value join this group at
										sign-in.
									</Text>
								}
							>
								{model.mappings.map((mapping) => (
									<MappingRow key={mapping.id} model={model} mapping={mapping} />
								))}
								<Button
									label="Add Claim Mapping"
									systemImage="plus"
									onPress={model.openAddMapping}
									modifiers={[tint(accent)]}
								/>
							</Section>
						) : null}
						{model.canManage ? <SettingsSaveBarSpacer /> : null}
					</Form>
				</FormErrorLayout>
				<ActionErrorAlert
					title="Couldn't Remove Mapping"
					message={model.actionErrorMessage}
					onDismiss={model.dismissActionError}
				/>
			</Host>
			{model.canManage ? (
				<SettingsSaveBar
					hasChanges={model.hasChanges}
					isSaving={model.isSaving}
					onSave={model.save}
					onRevert={model.revertChanges}
				/>
			) : null}
		</View>
	);
}
