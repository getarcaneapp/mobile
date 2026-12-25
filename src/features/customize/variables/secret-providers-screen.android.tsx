import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';

import { withCleanup } from '@/core/with-cleanup';
import { CenteredMessage } from '@/features/settings/shared/android-material';
import { AndroidToolbar } from '@/features/settings/shared/android-toolbar';
import { LongPressMenu, type RowMenuItem } from '@/features/settings/shared/long-press-menu';
import { parseArcaneDate } from '@/sdk/models/base/date';
import { SecretProvider } from '@/sdk/models/variable/SecretProvider';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialSectionHeader } from '@/ui/material/list';

import { providerStatus } from './secret-providers-logic';
import { useSecretProviders, type SecretProvidersModel } from './use-secret-providers';
import { relativeDuration } from './variable-format';

function statusColor(tone: ReturnType<typeof providerStatus>['tone']): string {
	switch (tone) {
		case 'error':
			return systemColors.red;
		case 'ok':
			return systemColors.green;
		case 'disabled':
		case 'pending':
			return colors.secondaryLabel as string;
	}
}

function rowMenu(model: SecretProvidersModel, provider: SecretProvider): RowMenuItem[] {
	const items: RowMenuItem[] = [];
	if (model.canUpdate)
		items.push({ id: 'edit', title: 'Edit', onPress: () => model.openEditor(provider) });
	if (model.canRefresh)
		items.push({ id: 'refresh', title: 'Refresh', onPress: () => model.refresh(provider) });
	if (model.canDelete)
		items.push({
			id: 'delete',
			title: 'Delete',
			destructive: true,
			onPress: () => model.setDeleteTarget(provider)
		});
	return items;
}

function ProviderRow({
	model,
	provider
}: {
	model: SecretProvidersModel;
	provider: SecretProvider;
}) {
	const status = providerStatus(provider);
	const fetchedAt = parseArcaneDate(provider.lastFetchedAt);
	return (
		<LongPressMenu
			items={rowMenu(model, provider)}
			title={provider.name}
			accessibilityLabel={provider.name}
			onPress={model.canUpdate ? () => model.openEditor(provider) : undefined}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 72,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<Icon
				name="key.horizontal.fill"
				size={24}
				color={provider.enabled ? m3.primary : colors.tertiaryLabel}
			/>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{provider.name}
				</Text>
				<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={1}>
					{SecretProvider.displayPreset(provider)}
				</Text>
				<Text style={[m3Type.bodySmall, { color: statusColor(status.tone) }]} numberOfLines={2}>
					{fetchedAt && status.tone === 'ok'
						? `${status.text} · Fetched ${relativeDuration(fetchedAt)} ago`
						: status.text}
				</Text>
			</View>
			{model.isRefreshing(provider) ? <ActivityIndicator color={m3.primary} /> : null}
			{model.canUpdate ? (
				<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />
			) : null}
		</LongPressMenu>
	);
}

export function SecretProvidersScreen() {
	const model = useSecretProviders();
	const [refreshing, setRefreshing] = useState(false);
	useItemDeleteConfirmation(model.deleteTarget, model.setDeleteTarget, (provider) => ({
		title: `Delete ${provider.name}?`,
		message: 'Its secrets are removed from every agent that receives them.',
		actions: [{ title: 'Delete', action: () => model.remove(provider) }],
		dismissOnConfirm: false
	}));

	const onRefresh = async () => {
		setRefreshing(true);
		await withCleanup(
			() => model.load(),
			() => setRefreshing(false)
		);
	};

	const refreshControl = (
		<RefreshControl
			refreshing={refreshing}
			onRefresh={() => void onRefresh()}
			colors={[systemColors.blue]}
		/>
	);

	let content;
	if (!model.canList) {
		content = (
			<CenteredMessage
				icon="lock.fill"
				title="Providers Access Required"
				message="Your role cannot view secret providers."
			/>
		);
	} else if (model.isLoading) {
		content = (
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
				<ArcaneLoadingView label="Loading providers…" />
			</View>
		);
	} else if (model.isUnsupported) {
		content = (
			<CenteredMessage
				icon="key.horizontal"
				title="Providers Unavailable"
				message="Update Arcane to manage secret providers from the app."
			/>
		);
	} else if (model.errorMessage !== undefined && model.providers.length === 0) {
		content = (
			<CenteredMessage
				icon="exclamationmark.triangle"
				title="Couldn't Load Providers"
				message={model.errorMessage}
				action={{ title: 'Try Again', onPress: () => void model.load() }}
			/>
		);
	} else if (model.providers.length === 0) {
		content = (
			<CenteredMessage
				icon="key.horizontal"
				title="No Providers"
				message="Add a provider to pull secrets from an external secrets manager."
				action={
					model.canCreate ? { title: 'Add Provider', onPress: () => model.openEditor() } : undefined
				}
			/>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'Secret Providers' }} />
			{model.canCreate && !model.isUnsupported ? (
				<AndroidToolbar
					items={[
						{
							kind: 'button',
							id: 'add',
							icon: 'plus',
							label: 'Add provider',
							onPress: () => model.openEditor()
						}
					]}
				/>
			) : null}
			{content === undefined ? (
				<GroupedFlashList
					data={model.providers.map((provider, index) => ({
						key: provider.id,
						type: 'provider',
						provider,
						grouped: groupPosition(index, model.providers.length)
					}))}
					extraData={model}
					renderEntry={({ provider }) => <ProviderRow model={model} provider={provider} />}
					header={<MaterialSectionHeader title="Providers" />}
					refreshControl={refreshControl}
				/>
			) : (
				<ScrollView
					contentInsetAdjustmentBehavior="automatic"
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
					refreshControl={refreshControl}
				>
					{content}
				</ScrollView>
			)}
		</>
	);
}
