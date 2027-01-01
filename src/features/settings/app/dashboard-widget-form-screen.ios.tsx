import {
	Button,
	Form,
	HStack,
	NavigationStack,
	Section,
	Spacer,
	Text,
	Toggle,
	Toolbar,
	ToolbarItem
} from '@expo/ui/swift-ui';
import {
	accessibilityAddTraits,
	buttonStyle,
	contentShape,
	disabled,
	foregroundStyle,
	navigationBarTitleDisplayMode,
	navigationTitle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { Image } from '@/ui/components/swiftui-image';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Host } from '@/ui/host';
import { ToastHost } from '@/ui/toast';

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
	const accent = useAccentColor();
	return (
		<Button
			onPress={onPress}
			modifiers={[
				buttonStyle('plain'),
				...(selected ? [accessibilityAddTraits(['isSelected'])] : [])
			]}
		>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<Text modifiers={[foregroundStyle(colors.label)]}>{title}</Text>
				<Spacer minLength={8} />
				{selected ? <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} /> : null}
			</HStack>
		</Button>
	);
}

function QuerySections({ model }: { model: DashboardWidgetFormModel }) {
	const { draft } = model;
	return (
		<>
			<Section title="Show">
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
			</Section>
			<Section title="Filters">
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
					<Toggle
						label="Updates Available"
						isOn={draft.filters['updates'] === 'has_update'}
						onIsOnChange={(isOn) => model.setFilter('updates', isOn ? 'has_update' : '')}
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
			</Section>
			{model.agents.length > 1 ? (
				<Section title="Agents">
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
				</Section>
			) : null}
		</>
	);
}

function TargetSections({ model }: { model: DashboardWidgetFormModel }) {
	const { draft, resources } = model;
	return (
		<>
			<Section title="Show">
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
			</Section>
			{resources.isNeeded ? (
				<Section title={model.resourceTitle}>
					<FormTextField
						title="Find"
						placeholder="Name"
						text={model.search}
						onChangeText={model.setSearch}
						autocapitalization="never"
						autocorrectionDisabled
					/>
					{resources.isLoading ? (
						<HStack>
							<Spacer />
							<ArcaneLoadingViewSwiftUI variant="inline" />
							<Spacer />
						</HStack>
					) : resources.items.length === 0 ? (
						<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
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
				</Section>
			) : null}
		</>
	);
}

export function DashboardWidgetFormScreen() {
	const model = useDashboardWidgetForm();
	const toolbarSymbol = useAppAccentToolbarSymbol();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle(model.isEditing ? 'Edit Widget' : 'New Widget'),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							<Section>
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
							</Section>
							{model.isQuery ? <QuerySections model={model} /> : <TargetSections model={model} />}
							{model.isEditing ? (
								<Section>
									<Button label="Delete Widget" role="destructive" onPress={model.remove} />
								</Section>
							) : null}
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} modifiers={toolbarSymbol} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label={model.isEditing ? 'Save' : 'Add'}
									onPress={model.save}
									modifiers={[disabled(!model.canSave), ...toolbarSymbol]}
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
