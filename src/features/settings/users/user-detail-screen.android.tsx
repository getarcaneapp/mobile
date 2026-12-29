import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { MaterialListItem } from '@/ui/material/list';

import { sourceCaption } from '../rbac/rbac-scope';
import { M3Section } from '../shared/android-material';
import { SettingsSaveBar, settingsSaveBarHeight } from '../shared/settings-save-bar';

import { useUserDetail } from './use-user-detail';

export function UserDetailScreen() {
	const model = useUserDetail();
	const { user } = model;

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: model.title }} />
			<FormErrorLayout error={model.formError}>
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ paddingBottom: settingsSaveBarHeight + 16 }}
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
			<SettingsSaveBar
				hasChanges={model.hasChanges}
				isSaving={model.isSaving}
				onSave={model.save}
				onRevert={model.revertChanges}
			/>
		</View>
	);
}
