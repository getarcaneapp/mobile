import { Stack } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListItem } from '@/ui/material/list';

import { ActionErrorAlert } from '../shared/action-error-alert';
import { M3Section, TextButtonRow } from '../shared/android-material';
import { LongPressMenu } from '../shared/long-press-menu';
import { SettingsSaveBar, settingsSaveBarHeight } from '../shared/settings-save-bar';

import { useGroupDetail } from './use-group-detail';

export function GroupDetailScreen() {
	const model = useGroupDetail();
	const { group } = model;

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: model.title }} />
			<FormErrorLayout error={model.formError}>
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{
						paddingBottom: (model.canManage ? settingsSaveBarHeight : 0) + 16
					}}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section title="Group">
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
					</M3Section>
					<M3Section title="Access">
						<MaterialListItem
							headline="Members"
							icon="person.2.fill"
							iconColor={systemColors.blue}
							trailingText={String(group?.memberCount ?? 0)}
							trailing={<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />}
							onPress={model.openMembers}
						/>
						<MaterialListItem
							headline="Role Assignments"
							icon="person.crop.rectangle.stack"
							iconColor={systemColors.indigo}
							trailingText={String(group?.roleAssignmentCount ?? 0)}
							trailing={<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />}
							onPress={model.openRoleAssignments}
						/>
					</M3Section>
					{model.canManage ? (
						<M3Section
							title="Claim Mappings"
							footer="Users whose OIDC or LDAP groups include a mapped value join this group at sign-in."
						>
							{model.mappings.map((mapping) =>
								mapping.source === 'env' ? (
									<MaterialListItem
										key={mapping.id}
										headline={mapping.claimValue}
										trailing={<Icon name="lock.fill" size={16} color={colors.tertiaryLabel} />}
									/>
								) : (
									<LongPressMenu
										key={mapping.id}
										title={mapping.claimValue}
										accessibilityLabel={mapping.claimValue}
										items={[
											{
												id: 'remove',
												title: 'Remove',
												destructive: true,
												onPress: () => model.requestDeleteMapping(mapping)
											}
										]}
										style={{ minHeight: 56, justifyContent: 'center', paddingHorizontal: 16 }}
									>
										<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
											{mapping.claimValue}
										</Text>
									</LongPressMenu>
								)
							)}
							<TextButtonRow title="Add Claim Mapping" onPress={model.openAddMapping} />
						</M3Section>
					) : null}
				</ScrollView>
			</FormErrorLayout>
			{model.canManage ? (
				<SettingsSaveBar
					hasChanges={model.hasChanges}
					isSaving={model.isSaving}
					onSave={model.save}
					onRevert={model.revertChanges}
				/>
			) : null}
			<ActionErrorAlert
				title="Couldn't Remove Mapping"
				message={model.actionErrorMessage}
				onDismiss={model.dismissActionError}
			/>
		</View>
	);
}
