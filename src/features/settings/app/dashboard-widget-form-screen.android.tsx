import { Stack } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';

import { M3Section, SwitchRow, TextButtonRow } from '../shared/android-material';
import { AndroidSaveToolbar } from '../shared/android-save-toolbar';
import { useDashboardWidgetForm, type DashboardWidgetFormModel } from './use-dashboard-widget-form';

function ChoiceRow({
	title,
	selected,
	onPress
}: {
	title: string;
	selected: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ selected }}
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 56,
				paddingHorizontal: 16
			}}
		>
			<Text numberOfLines={1} style={[m3Type.bodyLarge, { flex: 1, color: colors.label }]}>
				{title}
			</Text>
			{selected ? <Icon name="checkmark" size={22} color={m3.primary} /> : null}
		</Pressable>
	);
}

function QuerySections({ model }: { model: DashboardWidgetFormModel }) {
	const { draft } = model;
	return (
		<>
			<M3Section title="Show">
				<FormPicker
					title="Resource"
					selection={draft.resourceKind}
					onSelectionChange={model.setKind}
					options={model.kindOptions}
				/>
				<FormPicker
					title="Layout"
					selection={draft.display}
					onSelectionChange={model.setDisplay}
					options={model.displayOptions}
				/>
				{draft.display === 'list' ? (
					<FormPicker
						title="Items"
						selection={draft.limit}
						onSelectionChange={model.setLimit}
						options={model.limitOptions}
					/>
				) : null}
			</M3Section>
			<M3Section title="Filters">
				{model.statusOptions.length > 0 ? (
					<FormPicker
						title="Status"
						selection={draft.filters['status'] ?? ''}
						onSelectionChange={(value) => model.setFilter('status', value)}
						options={model.statusOptions}
					/>
				) : null}
				{model.usageOptions.length > 0 ? (
					<FormPicker
						title="Usage"
						selection={draft.filters['inUse'] ?? ''}
						onSelectionChange={(value) => model.setFilter('inUse', value)}
						options={model.usageOptions}
					/>
				) : null}
				{model.filtersUpdates ? (
					<SwitchRow
						title="Updates Available"
						value={draft.filters['updates'] === 'has_update'}
						onValueChange={(isOn) => model.setFilter('updates', isOn ? 'has_update' : '')}
					/>
				) : null}
				<FormTextField
					title="Search"
					placeholder="Any"
					text={draft.search}
					onChangeText={model.setQuerySearch}
					autocapitalization="never"
					autocorrectionDisabled
				/>
				<FormTextField
					title="Label"
					placeholder="key or key=value"
					text={draft.filters['label'] ?? ''}
					onChangeText={(value) => model.setFilter('label', value)}
					autocapitalization="never"
					autocorrectionDisabled
				/>
			</M3Section>
			{model.agents.length > 1 ? (
				<M3Section title="Agents">
					<ChoiceRow
						title="All Agents"
						selected={draft.environmentIds.length === 0}
						onPress={model.selectAllAgents}
					/>
					{model.agents.map((agent) => (
						<ChoiceRow
							key={agent.id}
							title={agent.name}
							selected={draft.environmentIds.includes(agent.id)}
							onPress={() => model.selectAgent(agent.id)}
						/>
					))}
				</M3Section>
			) : null}
		</>
	);
}

function TargetSections({ model }: { model: DashboardWidgetFormModel }) {
	const { draft, resources } = model;
	return (
		<>
			<M3Section title="Show">
				{draft.type === 'resource' ? (
					<FormPicker
						title="Resource"
						selection={draft.resourceKind}
						onSelectionChange={model.setKind}
						options={model.kindOptions}
					/>
				) : null}
				<FormPicker
					title="Agent"
					selection={draft.environmentIds[0] ?? ''}
					onSelectionChange={model.selectAgent}
					options={[
						...(draft.environmentIds[0] === undefined ? [{ value: '', label: 'Choose…' }] : []),
						...model.agents.map((agent) => ({ value: agent.id, label: agent.name }))
					]}
				/>
			</M3Section>
			{resources.isNeeded ? (
				<M3Section title={model.resourceTitle}>
					<FormTextField
						title="Find"
						placeholder="Name"
						text={model.search}
						onChangeText={model.setSearch}
						autocapitalization="never"
						autocorrectionDisabled
					/>
					{resources.isLoading ? (
						<View style={{ alignItems: 'center', padding: 16 }}>
							<ArcaneLoadingView variant="inline" />
						</View>
					) : resources.items.length === 0 ? (
						<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, padding: 16 }]}>
							{resources.error ?? 'No matches'}
						</Text>
					) : (
						resources.items.map((item) => (
							<ChoiceRow
								key={item.id}
								title={item.name}
								selected={draft.resourceId === item.id}
								onPress={() => model.selectResource(item)}
							/>
						))
					)}
				</M3Section>
			) : null}
		</>
	);
}

export function DashboardWidgetFormScreen() {
	const model = useDashboardWidgetForm();
	return (
		<>
			<Stack.Screen options={{ title: model.isEditing ? 'Edit Widget' : 'New Widget' }} />
			<AndroidSaveToolbar
				title={model.isEditing ? 'Save' : 'Add'}
				hasChanges
				isSaving={false}
				canSave={model.canSave}
				onSave={model.save}
			/>
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 48 }}
				keyboardShouldPersistTaps="handled"
			>
				<M3Section>
					<FormPicker
						title="Type"
						selection={model.draft.type}
						onSelectionChange={model.setType}
						options={model.typeOptions}
					/>
					<FormTextField
						title="Title"
						placeholder={model.titlePlaceholder}
						text={model.draft.title}
						onChangeText={model.setTitle}
					/>
				</M3Section>
				{model.isQuery ? <QuerySections model={model} /> : <TargetSections model={model} />}
				{model.isEditing ? (
					<M3Section>
						<TextButtonRow title="Delete Widget" destructive onPress={model.remove} />
					</M3Section>
				) : null}
			</ScrollView>
		</>
	);
}
