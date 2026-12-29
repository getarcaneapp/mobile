import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { MaterialListItem } from '@/ui/material/list';

import { sourceCaption } from '../rbac/rbac-scope';
import { M3Section } from '../shared/android-material';
import { AndroidSaveToolbar, DiscardChangesRow } from '../shared/android-save-toolbar';

import { useUserDetail } from './use-user-detail';

export function UserDetailScreen() {
	const model = useUserDetail();
	const { user } = model;
	const action = { hasChanges: model.hasChanges, isSaving: model.isSaving };

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: model.title }} />
			<AndroidSaveToolbar {...action} onSave={model.save} />
			<FormErrorLayout error={model.formError}>
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ paddingBottom: 32 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section title="Identity" footer={model.isLdapManaged ? 'Managed by LDAP' : undefined}>
						<FormValueRow title="Username" value={user?.username ?? ''} />
						{model.isLdapManaged ? (
							<>
								<FormValueRow title="Email" value={model.email} />
								<FormValueRow title="Display Name" value={model.displayName} />
							</>
						) : (
							<>
								<FormTextField
									title="Email"
									placeholder="Optional"
									text={model.email}
									onChangeText={model.setEmail}
									keyboardType="email-address"
									autocapitalization="never"
									autocorrectionDisabled
								/>
								<FormTextField
									title="Display Name"
									placeholder="Optional"
									text={model.displayName}
									onChangeText={model.setDisplayName}
									autocapitalization="words"
								/>
							</>
						)}
						<DiscardChangesRow {...action} onDiscard={model.revertChanges} />
					</M3Section>
					<M3Section title="Access">
						{
							<MaterialListItem
								headline="Role Assignments"
								supporting="Manage global and per-agent roles"
								icon="person.crop.rectangle.stack"
								iconColor={systemColors.indigo}
								onPress={model.openRoleAssignments}
							/>
						}
					</M3Section>
					{model.groups.length > 0 ? (
						<M3Section title="Groups">
							{model.groups.map((group) => (
								<MaterialListItem
									key={`${group.id}#${group.source}`}
									headline={group.name}
									supporting={sourceCaption(group.source)}
									icon="person.3.fill"
									iconColor={systemColors.blue}
									onPress={() => model.openGroup(group)}
								/>
							))}
						</M3Section>
					) : null}
				</ScrollView>
			</FormErrorLayout>
		</View>
	);
}
