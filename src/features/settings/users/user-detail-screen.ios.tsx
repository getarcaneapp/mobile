import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import { Button, Form, HStack, Label, Section, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	padding,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import { systemColors } from '@/theme/colors';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { DisclosureChevron, SettingsRow } from '@/ui/settings-row';

import { sourceCaption } from '../rbac/rbac-scope';

import { DiscardChangesRow, SaveToolbar } from '../shared/save-toolbar';

import { useUserDetail } from './use-user-detail';

export function UserDetailScreen() {
	const model = useUserDetail();
	const { user } = model;
	const action = { hasChanges: model.hasChanges, isSaving: model.isSaving };

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: model.title, headerLargeTitleEnabled: false }} />
			<SaveToolbar {...action} onSave={model.save} />
			<Host style={{ flex: 1 }}>
				<FormErrorLayout error={model.formError}>
					<Form>
						<Section
							header={<Text>Identity</Text>}
							footer={
								model.isLdapManaged ? (
									<Label title="Managed by LDAP" systemImage="lock.fill" />
								) : undefined
							}
						>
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
						</Section>
						<Section title="Access">
							{
								<Button onPress={model.openRoleAssignments} modifiers={[buttonStyle('plain')]}>
									<HStack modifiers={[contentShape(shapes.rectangle())]}>
										<HStack spacing={12} modifiers={[padding({ vertical: 3 })]}>
											<Image
												systemName="person.crop.rectangle.stack"
												modifiers={[foregroundStyle(systemColors.indigo), frame({ width: 28 })]}
											/>
											<VStack alignment="leading" spacing={3}>
												<Text>Role Assignments</Text>
												<Text
													modifiers={[
														font({ textStyle: 'caption' }),
														foregroundStyle({ type: 'hierarchical', style: 'secondary' })
													]}
												>
													Manage global and per-agent roles
												</Text>
											</VStack>
										</HStack>
										<Spacer />
										<DisclosureChevron />
									</HStack>
								</Button>
							}
						</Section>
						{model.groups.length > 0 ? (
							<Section title="Groups">
								{model.groups.map((group) => (
									<Button
										key={`${group.id}#${group.source}`}
										onPress={() => model.openGroup(group)}
										modifiers={[buttonStyle('plain')]}
									>
										<HStack modifiers={[contentShape(shapes.rectangle())]}>
											<SettingsRow
												title={group.name}
												subtitle={sourceCaption(group.source)}
												systemImage="person.3.fill"
												color={systemColors.blue}
											/>
											<Spacer />
											<DisclosureChevron />
										</HStack>
									</Button>
								))}
							</Section>
						) : null}
					</Form>
				</FormErrorLayout>
			</Host>
		</View>
	);
}
