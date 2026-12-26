import {
	Button,
	ConfirmationDialog,
	ContentUnavailableView,
	ContextMenu,
	Divider,
	HStack,
	List,
	ProgressView,
	Section,
	Spacer,
	SwipeActions,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	listStyle,
	refreshable,
	shapes,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { parseArcaneDate } from '@/sdk/models/base/date';
import { SecretProvider } from '@/sdk/models/variable/SecretProvider';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { DestructiveLabel } from '@/ui/components/labels';
import { Image } from '@/ui/components/swiftui-image';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Host } from '@/ui/host';
import { DisclosureChevron } from '@/ui/settings-row';

import { providerStatus } from './secret-providers-logic';
import { useSecretProviders, type SecretProvidersModel } from './use-secret-providers';
import { relativeDuration } from './variable-format';

const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });

function statusColor(tone: ReturnType<typeof providerStatus>['tone']): string | undefined {
	switch (tone) {
		case 'error':
			return systemColors.red;
		case 'ok':
			return systemColors.green;
		case 'disabled':
		case 'pending':
			return undefined;
	}
}

function ProviderRow({
	model,
	provider
}: {
	model: SecretProvidersModel;
	provider: SecretProvider;
}) {
	const accent = useAccentColor();
	const status = providerStatus(provider);
	const color = statusColor(status.tone);
	const fetchedAt = parseArcaneDate(provider.lastFetchedAt);
	return (
		<HStack
			spacing={12}
			modifiers={[
				frame({ maxWidth: Infinity, alignment: 'leading' }),
				contentShape(shapes.rectangle())
			]}
		>
			<Image
				systemName="key.horizontal.fill"
				modifiers={[foregroundStyle(provider.enabled ? accent : systemColors.gray)]}
			/>
			<VStack alignment="leading" spacing={2} modifiers={[accessibilityElement('combine')]}>
				<Text>{provider.name}</Text>
				<Text modifiers={[font({ textStyle: 'subheadline' }), secondary]}>
					{SecretProvider.displayPreset(provider)}
				</Text>
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle(color ?? { type: 'hierarchical', style: 'secondary' })
					]}
				>
					{fetchedAt && status.tone === 'ok'
						? `${status.text} · Fetched ${relativeDuration(fetchedAt)} ago`
						: status.text}
				</Text>
			</VStack>
			<Spacer />
			{model.isRefreshing(provider) ? <ProgressView /> : null}
			{model.canUpdate ? <DisclosureChevron /> : null}
		</HStack>
	);
}

function ProviderMenu({
	model,
	provider
}: {
	model: SecretProvidersModel;
	provider: SecretProvider;
}) {
	return (
		<>
			{model.canUpdate ? (
				<Button label="Edit" systemImage="pencil" onPress={() => model.openEditor(provider)} />
			) : null}
			{model.canRefresh ? (
				<Button
					label="Refresh"
					systemImage="arrow.clockwise"
					onPress={() => model.refresh(provider)}
				/>
			) : null}
			{model.canDelete ? (
				<>
					<Divider />
					<Button
						role="destructive"
						onPress={() => model.setDeleteTarget(provider)}
						modifiers={[tint(systemColors.red)]}
					>
						<DestructiveLabel text="Delete" />
					</Button>
				</>
			) : null}
		</>
	);
}

function ProviderListRow({
	model,
	provider
}: {
	model: SecretProvidersModel;
	provider: SecretProvider;
}) {
	const row = <ProviderRow model={model} provider={provider} />;
	return (
		<SwipeActions>
			<ContextMenu>
				<ContextMenu.Trigger>
					{model.canUpdate ? (
						<Button onPress={() => model.openEditor(provider)} modifiers={[buttonStyle('plain')]}>
							{row}
						</Button>
					) : (
						row
					)}
				</ContextMenu.Trigger>
				<ContextMenu.Items>
					<ProviderMenu model={model} provider={provider} />
				</ContextMenu.Items>
			</ContextMenu>
			<SwipeActions.Actions edge="leading" allowsFullSwipe={false}>
				{model.canRefresh ? (
					<Button
						label="Refresh"
						systemImage="arrow.clockwise"
						onPress={() => model.refresh(provider)}
						modifiers={[tint(systemColors.blue)]}
					/>
				) : null}
			</SwipeActions.Actions>
			<SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
				{model.canDelete ? (
					<Button
						role="destructive"
						label="Delete"
						systemImage="trash"
						onPress={() => model.setDeleteTarget(provider)}
					/>
				) : null}
			</SwipeActions.Actions>
		</SwipeActions>
	);
}

const providerKey = (provider: SecretProvider) => provider.id;

function ProviderList({ model }: { model: SecretProvidersModel }) {
	const deleteTarget = model.deleteTarget;
	return (
		<ConfirmationDialog
			title={`Delete ${deleteTarget?.name ?? 'provider'}?`}
			titleVisibility="visible"
			isPresented={deleteTarget !== undefined}
			onIsPresentedChange={(isPresented) => {
				if (!isPresented) model.setDeleteTarget(undefined);
			}}
		>
			<ConfirmationDialog.Trigger>
				<List modifiers={[listStyle('insetGrouped'), refreshable(model.load)]}>
					<Section title="Providers">
						<List.ForEach data={model.providers} keyExtractor={providerKey} estimatedItemSize={72}>
							{({ item: provider }) => <ProviderListRow model={model} provider={provider} />}
						</List.ForEach>
					</Section>
				</List>
			</ConfirmationDialog.Trigger>
			<ConfirmationDialog.Actions>
				<Button
					label="Delete"
					role="destructive"
					onPress={() => {
						if (deleteTarget) model.remove(deleteTarget);
					}}
				/>
			</ConfirmationDialog.Actions>
			<ConfirmationDialog.Message>
				<Text>Its secrets are removed from every agent that receives them.</Text>
			</ConfirmationDialog.Message>
		</ConfirmationDialog>
	);
}

export function SecretProvidersScreen() {
	const model = useSecretProviders();
	const accent = useAccentColor();
	const fill = frame({ maxWidth: Infinity, maxHeight: Infinity });

	let content;
	if (!model.canList) {
		content = (
			<ContentUnavailableView
				title="Providers Access Required"
				systemImage="lock.fill"
				description="Your role cannot view secret providers."
			/>
		);
	} else if (model.isLoading) {
		content = (
			<VStack modifiers={[fill]}>
				<ArcaneLoadingViewSwiftUI label="Loading providers…" />
			</VStack>
		);
	} else if (model.isUnsupported) {
		content = (
			<ContentUnavailableView
				title="Providers Unavailable"
				systemImage="key.horizontal"
				description="Update Arcane to manage secret providers from the app."
			/>
		);
	} else if (model.errorMessage !== undefined && model.providers.length === 0) {
		content = (
			<UnavailableView
				title="Couldn't Load Providers"
				systemImage="exclamationmark.triangle"
				description={model.errorMessage}
				actions={[{ title: 'Try Again', onPress: () => void model.load() }]}
			/>
		);
	} else if (model.providers.length === 0) {
		content = (
			<UnavailableView
				title="No Providers"
				systemImage="key.horizontal"
				description="Add a provider to pull secrets from an external secrets manager."
				actions={
					model.canCreate ? [{ title: 'Add Provider', onPress: () => model.openEditor() }] : []
				}
			/>
		);
	} else {
		content = <ProviderList model={model} />;
	}

	return (
		<>
			<Stack.Screen options={{ title: 'Secret Providers' }} />
			{model.canCreate && !model.isUnsupported ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						icon="plus"
						separateBackground
						accessibilityLabel="Add provider"
						onPress={() => model.openEditor()}
					/>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>{content}</Host>
		</>
	);
}
