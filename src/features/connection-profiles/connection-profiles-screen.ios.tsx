import { Host } from '@/ui/host';
import {
	Button,
	ContentUnavailableView,
	ContextMenu,
	Form,
	HStack,
	Label,
	List,
	Menu,
	NavigationStack,
	SecureField,
	Section,
	Spacer,
	SwipeActions,
	Text,
	TextField,
	Toolbar,
	ToolbarItem,
	VStack,
	useNativeState,
	type SecureFieldRef,
	type TextFieldRef
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import {
	accessibilityHint,
	accessibilityLabel,
	accessibilityValue,
	autocorrectionDisabled,
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	frame,
	keyboardType,
	lineLimit,
	listRowBackground,
	listStyle,
	navigationBarTitleDisplayMode,
	navigationTitle,
	onSubmit,
	shapes,
	submitLabel,
	textContentType,
	textInputAutocapitalization,
	tint,
	truncationMode,
	type ModifierConfig
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { View } from 'react-native';

import type { ConnectionProfile } from '@/core/connection-profiles/connection-profile-sync';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { DeleteConfirmationHost } from '@/ui/components/delete-confirmation';
import { DestructiveLabel } from '@/ui/components/labels';
import { AppToolbar } from '@/ui/components/toolbar';
import { ToastHost } from '@/ui/toast';

import {
	connectionProfilesConfirmationHost,
	useConnectionProfileEditor,
	useConnectionProfiles,
	type ConnectionProfileEditorModel,
	type ConnectionProfilesModel,
	type HeaderDraft
} from './use-connection-profiles';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

export function ConnectionProfilesScreen({ pushed = false }: { pushed?: boolean }) {
	const toolbarAccent = useAppAccentToolbarSymbol();
	const model = useConnectionProfiles({ pushed });
	if (pushed) {
		return (
			<>
				<Stack.Screen options={{ title: 'Connection Profiles', headerLargeTitleEnabled: false }} />
				<AppToolbar>
					<Stack.Toolbar.Button
						icon="plus"
						accessibilityLabel="Add Connection Profile"
						onPress={model.addProfile}
					/>
				</AppToolbar>
				<Host style={{ flex: 1 }}>
					<ProfilesList model={model} />
				</Host>
			</>
		);
	}
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<ProfilesList
							model={model}
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle('Connection Profiles'),
								navigationBarTitleDisplayMode('inline')
							]}
						/>
						<Toolbar.Content>
							{model.isSelecting ? (
								<ToolbarItem placement="cancellationAction">
									<Button label="Done" onPress={model.done} modifiers={toolbarAccent} />
								</ToolbarItem>
							) : null}
							<ToolbarItem placement="primaryAction">
								<Button
									onPress={model.addProfile}
									modifiers={[...toolbarAccent, accessibilityLabel('Add Connection Profile')]}
								>
									<Image systemName="plus" />
								</Button>
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<DeleteConfirmationHost hostID={connectionProfilesConfirmationHost} />
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}

function ProfilesList({
	model,
	modifiers = []
}: {
	model: ConnectionProfilesModel;
	modifiers?: ModifierConfig[];
}) {
	return (
		<List modifiers={[listStyle('insetGrouped'), ...modifiers]}>
			{model.canSaveCurrentServer ? (
				<Section
					footer={
						<Text>Adds the connected server as a profile. Edit it to include a saved sign-in.</Text>
					}
				>
					<Button onPress={model.saveCurrentServer}>
						<Label title="Save Current Server" systemImage="plus.circle.fill" />
					</Button>
				</Section>
			) : null}
			<Section
				header={<Text>Saved Profiles</Text>}
				footer={
					<VStack alignment="leading" spacing={6}>
						<Text>{model.syncStateDescription}</Text>
						<Text>{model.copy.listFooter}</Text>
					</VStack>
				}
			>
				{model.profiles.length === 0 ? (
					<ContentUnavailableView
						title="No Connection Profiles"
						systemImage="server.rack"
						description={model.copy.emptyDescription}
						modifiers={[
							frame({ maxWidth: Infinity, minHeight: 220 }),
							listRowBackground('#00000000')
						]}
					/>
				) : (
					model.profiles.map((profile) => (
						<ProfileRow key={profile.id} model={model} profile={profile} />
					))
				)}
			</Section>
		</List>
	);
}

function ProfileRow({
	model,
	profile
}: {
	model: ConnectionProfilesModel;
	profile: ConnectionProfile;
}) {
	const current = model.isCurrent(profile);
	const row = (
		<Button
			onPress={() => model.select(profile)}
			modifiers={[
				buttonStyle('plain'),
				accessibilityLabel(`${profile.name}, ${profile.serverURL}`),
				accessibilityValue(model.accessibilityValue(profile)),
				accessibilityHint(model.isSelecting ? 'Connects to this server' : 'Switches to this server')
			]}
		>
			<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
				<Image
					systemName={current ? 'checkmark.circle.fill' : 'server.rack'}
					modifiers={[
						foregroundStyle(current ? systemColors.green : systemColors.teal),
						frame({ width: 28 })
					]}
				/>
				<VStack alignment="leading" spacing={3}>
					<Text modifiers={[foregroundStyle('primary'), lineLimit(1)]}>{profile.name}</Text>
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
							lineLimit(1),
							truncationMode('middle')
						]}
					>
						{profile.serverURL}
					</Text>
				</VStack>
				<Spacer minLength={8} />
				{model.hasCredential(profile) ? (
					<Image
						systemName="key.fill"
						modifiers={[
							font({ textStyle: 'caption', weight: 'semibold' }),
							foregroundStyle(systemColors.blue),
							accessibilityLabel(model.copy.credentialBadge)
						]}
					/>
				) : null}
				{model.hasHeaders(profile) ? (
					<Image
						systemName="lock.shield"
						modifiers={[
							font({ textStyle: 'caption', weight: 'semibold' }),
							foregroundStyle(systemColors.indigo),
							accessibilityLabel(model.copy.headersBadge)
						]}
					/>
				) : null}
				{current ? (
					<Text
						modifiers={[
							font({ textStyle: 'caption', weight: 'semibold' }),
							foregroundStyle(systemColors.green)
						]}
					>
						Current
					</Text>
				) : (
					<Image
						systemName="chevron.right"
						modifiers={[
							font({ textStyle: 'footnote', weight: 'semibold' }),
							foregroundStyle({ type: 'hierarchical', style: 'tertiary' })
						]}
					/>
				)}
			</HStack>
		</Button>
	);
	return (
		<SwipeActions>
			<ContextMenu>
				<ContextMenu.Items>
					<Button onPress={() => model.editProfile(profile)}>
						<Label title="Edit Profile" systemImage="pencil" />
					</Button>
					<Button
						role="destructive"
						onPress={() => model.confirmDelete(profile)}
						modifiers={[tint(systemColors.red)]}
					>
						<DestructiveLabel text="Delete Profile" />
					</Button>
				</ContextMenu.Items>
				<ContextMenu.Trigger>{row}</ContextMenu.Trigger>
			</ContextMenu>
			<SwipeActions.Actions edge="trailing">
				<Button
					role="destructive"
					onPress={() => model.confirmDelete(profile)}
					modifiers={[tint(systemColors.red)]}
				>
					<Label title="Delete" systemImage="trash" />
				</Button>
				<Button onPress={() => model.editProfile(profile)} modifiers={[tint(systemColors.blue)]}>
					<Label title="Edit" systemImage="pencil" />
				</Button>
			</SwipeActions.Actions>
		</SwipeActions>
	);
}

function HeaderFields({
	model,
	header
}: {
	model: ConnectionProfileEditorModel;
	header: HeaderDraft;
}) {
	const { name, value } = header;
	const nameText = useNativeState(name);
	const valueText = useNativeState(value);
	const syncTexts = useEffectEvent((values: { name: string; value: string }) => {
		if (nameText.get() !== values.name) nameText.set(values.name);
		if (valueText.get() !== values.value) valueText.set(values.value);
	});
	useEffect(() => {
		syncTexts({ name, value });
	}, [name, value]);
	return (
		<HStack spacing={12}>
			<VStack alignment="leading" spacing={8}>
				<TextField
					text={nameText}
					placeholder="Header Name"
					onTextChange={(text) => model.setHeaderName(header.id, text)}
					modifiers={[
						accessibilityLabel('Header Name'),
						textInputAutocapitalization('never'),
						autocorrectionDisabled()
					]}
				/>
				<SecureField
					text={valueText}
					placeholder="Value"
					onTextChange={(text) => model.setHeaderValue(header.id, text)}
					modifiers={[accessibilityLabel(`Value for ${name.trim() || 'header'}`)]}
				/>
			</VStack>
			<Button
				onPress={() => model.removeHeader(header.id)}
				modifiers={[
					buttonStyle('borderless'),
					accessibilityLabel(`Remove ${name.trim() || 'header'}`)
				]}
			>
				<Image systemName="minus.circle.fill" modifiers={[foregroundStyle(systemColors.red)]} />
			</Button>
		</HStack>
	);
}

function HeadersSection({ model }: { model: ConnectionProfileEditorModel }) {
	if (model.credentialLoadState !== 'ready') return null;
	return (
		<Section
			header={<Text>Custom Headers (Optional)</Text>}
			footer={<Text>{model.headersNotice ?? model.copy.headersFooter}</Text>}
		>
			{model.headers.map((header) => (
				<HeaderFields key={header.id} model={model} header={header} />
			))}
			{model.canAddHeader ? (
				<Menu label={<Label title="Add Header" systemImage="plus.circle.fill" />}>
					{model.headerPresets.map((preset) => (
						<Button
							key={preset.id}
							label={preset.title}
							onPress={() => model.addHeaderPreset(preset)}
						/>
					))}
					<Button label="Custom Header" onPress={model.addHeader} />
				</Menu>
			) : null}
		</Section>
	);
}

function focusField(field: TextFieldRef | SecureFieldRef | null) {
	void field?.focus().catch(() => {});
}

export function ConnectionProfileEditorScreen() {
	const toolbarAccent = useAppAccentToolbarSymbol();
	const model = useConnectionProfileEditor();
	const [nameField, setNameField] = useState<TextFieldRef | null>(null);
	const [serverField, setServerField] = useState<TextFieldRef | null>(null);
	const [usernameField, setUsernameField] = useState<TextFieldRef | null>(null);
	const [passwordField, setPasswordField] = useState<SecureFieldRef | null>(null);

	const { name, serverURL, username, password } = model;
	const nameText = useNativeState(name);
	const serverText = useNativeState(serverURL);
	const usernameText = useNativeState(username);
	const passwordText = useNativeState(password);
	const syncTexts = useEffectEvent(
		(values: { name: string; serverURL: string; username: string; password: string }) => {
			if (nameText.get() !== values.name) nameText.set(values.name);
			if (serverText.get() !== values.serverURL) serverText.set(values.serverURL);
			if (usernameText.get() !== values.username) usernameText.set(values.username);
			if (passwordText.get() !== values.password) passwordText.set(values.password);
		}
	);
	useEffect(() => {
		syncTexts({ name, serverURL, username, password });
	}, [name, serverURL, username, password]);

	const initialFocusField = useEffectEvent(() => model.initialFocus);
	const focusInitially = useEffectEvent((field: 'name' | 'serverURL') =>
		focusField(field === 'name' ? nameField : serverField)
	);
	useEffect(() => {
		const field = initialFocusField();
		if (field === undefined) return;
		const timer = setTimeout(() => focusInitially(field), 350);
		return () => clearTimeout(timer);
	}, []);

	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle(model.title),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							<Section
								header={<Text>Profile</Text>}
								footer={<Text>{model.copy.serverURLFooter}</Text>}
							>
								<TextField
									ref={setNameField}
									text={nameText}
									placeholder="Home Server"
									onTextChange={model.setName}
									modifiers={[
										accessibilityLabel('Name'),
										submitLabel('next'),
										onSubmit(() => focusField(serverField))
									]}
								/>
								<TextField
									ref={setServerField}
									text={serverText}
									placeholder="arcane.example.com"
									onTextChange={model.setServerURL}
									modifiers={[
										accessibilityLabel('Server URL'),
										textInputAutocapitalization('never'),
										autocorrectionDisabled(),
										keyboardType('url'),
										textContentType('URL'),
										submitLabel('next'),
										onSubmit(() => focusField(usernameField))
									]}
								/>
							</Section>
							{model.headersFirst ? <HeadersSection model={model} /> : null}
							<Section
								header={<Text>Sign-In (Optional)</Text>}
								footer={<Text>{model.signInNotice ?? model.copy.signInFooter}</Text>}
							>
								{model.credentialLoadState === 'loading' ? (
									<HStack spacing={10}>
										<ArcaneLoadingViewSwiftUI label="Loading Saved Sign-In" variant="inline" />
									</HStack>
								) : model.credentialLoadState === 'failed' ? (
									<Button label="Retry Loading Sign-In" onPress={model.loadCredential} />
								) : (
									<>
										<TextField
											ref={setUsernameField}
											text={usernameText}
											placeholder="Username"
											onTextChange={model.setUsername}
											modifiers={[
												textInputAutocapitalization('never'),
												autocorrectionDisabled(),
												textContentType('username'),
												submitLabel('next'),
												onSubmit(() => focusField(passwordField))
											]}
										/>
										<SecureField
											ref={setPasswordField}
											text={passwordText}
											placeholder="Password"
											onTextChange={model.setPassword}
											modifiers={[
												textContentType('password'),
												submitLabel('done'),
												onSubmit(model.save)
											]}
										/>
										{model.hasExistingCredential ? (
											<Button
												label="Remove Saved Sign-In"
												role="destructive"
												onPress={model.removeSavedSignIn}
											/>
										) : null}
									</>
								)}
							</Section>
							{model.headersFirst ? null : <HeadersSection model={model} />}
							{model.validationMessage ? (
								<Section>
									<Label
										title={model.validationMessage}
										systemImage="exclamationmark.triangle.fill"
										modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(systemColors.red)]}
									/>
								</Section>
							) : null}
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} modifiers={toolbarAccent} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label="Save"
									onPress={model.save}
									modifiers={[...toolbarAccent, disabled(!model.canSave)]}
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
