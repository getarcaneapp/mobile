import { Host } from '@/ui/host';
import {
	Button,
	ContentUnavailableView,
	DisclosureGroup,
	Form,
	HStack,
	Label,
	LabeledContent,
	List,
	Section,
	Spacer,
	Text,
	Toggle,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	buttonStyle,
	contentShape,
	controlSize,
	disabled as disabledModifier,
	fixedSize,
	font,
	foregroundStyle,
	refreshable,
	shapes,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { DisclosureChevron } from '@/ui/settings-row';

import { ArcaneLoadingView } from './arcane-loading-view';
import { FormErrorLayout } from './form-error-layout';
import { FormNumberField, FormPicker, FormSecureField, FormTextField } from './form-fields';
import { SettingScheduleField } from './setting-schedule-field';
import {
	draftHasChanges,
	scopeOfflineCaption,
	scopePickerOptions,
	useDraft,
	fieldIsReadOnly,
	isFieldVisible,
	registeredSettingsDraft,
	fieldLockCaption,
	type EnvironmentSettingsDraft
} from './settings-form-draft';
import {
	useOpenContainerMultiSelect,
	type ContainerMultiSelectParams
} from './settings-form-navigation';
import {
	SettingsSaveBar,
	SettingsSaveBarSpacer
} from '@/features/settings/shared/settings-save-bar';
import {
	containerSelectRows,
	excludedCountLabel,
	filterContainerSelectRows,
	networkOptions,
	optionLabel,
	numberFieldHelper,
	selectedContainerNames,
	settingBool,
	toggleContainerSelection,
	type SettingFieldDef,
	type SettingsCategoryDef,
	type SettingsSectionDef
} from './settings-form.types';
import { useSettingsCategory } from './use-settings-category';

type MixedSettingGroup = { value: string; label: string; agents: string[] };

export function AgentScopeRow({ draft }: { draft: EnvironmentSettingsDraft }) {
	const options = useDraft(draft, (s) => s.scopeOptions);
	const scope = useDraft(draft, (s) => s.scope);
	const hasChanges = useDraft(draft, draftHasChanges);
	const isLoading = useDraft(draft, (s) => s.isLoading);
	const isSaving = useDraft(draft, (s) => s.isSaving);
	if (!options.length) return null;
	const isDisabled = hasChanges || isLoading || isSaving;
	const offline = scopeOfflineCaption(options);
	return (
		<Section
			footer={offline ? <Text>{offline}</Text> : undefined}
			modifiers={isDisabled ? [disabledModifier(true)] : []}
		>
			<FormPicker
				title="Applying settings for"
				selection={scope}
				onSelectionChange={(value) => draft.getState().setScope(value)}
				options={scopePickerOptions(options)}
			/>
		</Section>
	);
}

type SettingFieldRowProps = {
	field: SettingFieldDef;
	draft: EnvironmentSettingsDraft;
	onOpenContainerSelect: (field: SettingFieldDef) => void;
	disabled?: boolean;
};

function MixedSettingFieldRow({
	field,
	groups,
	lockCaption,
	canEdit,
	onSelectValue
}: {
	field: SettingFieldDef;
	groups: MixedSettingGroup[];
	lockCaption: string | undefined;
	canEdit: boolean;
	onSelectValue: (value: string) => void;
}) {
	const accent = useAccentColor();
	const [isExpanded, setIsExpanded] = useState(false);

	return (
		<DisclosureGroup
			isExpanded={isExpanded}
			onIsExpandedChange={setIsExpanded}
			modifiers={[tint(colors.secondaryLabel)]}
		>
			<DisclosureGroup.Label>
				<VStack alignment="leading" spacing={4}>
					<HStack spacing={12}>
						<VStack alignment="leading" spacing={2}>
							<Text modifiers={[foregroundStyle(colors.label)]}>{field.label}</Text>
							{field.description ? (
								<Text
									modifiers={[
										font({ textStyle: 'caption' }),
										foregroundStyle(colors.secondaryLabel)
									]}
								>
									{field.description}
								</Text>
							) : null}
						</VStack>
						<Spacer minLength={8} />
						<Text modifiers={[foregroundStyle(colors.secondaryLabel)]}>Mixed</Text>
					</HStack>
					{lockCaption !== undefined ? (
						<Label
							title={lockCaption}
							systemImage="lock.fill"
							modifiers={[font({ textStyle: 'caption' }), foregroundStyle(colors.secondaryLabel)]}
						/>
					) : null}
				</VStack>
			</DisclosureGroup.Label>
			{groups.map((group) => (
				<HStack key={group.value} spacing={12}>
					<VStack alignment="leading" spacing={2}>
						<Text
							modifiers={[
								font({ textStyle: 'subheadline', weight: 'medium' }),
								foregroundStyle(colors.label)
							]}
						>
							{group.label}
						</Text>
						<Text
							modifiers={[font({ textStyle: 'caption' }), foregroundStyle(colors.secondaryLabel)]}
						>
							{group.agents.join(', ')}
						</Text>
					</VStack>
					<Spacer minLength={8} />
					{canEdit ? (
						<Button
							label="Use for all"
							onPress={() => onSelectValue(group.value)}
							modifiers={[buttonStyle('bordered'), controlSize('small'), tint(accent), fixedSize()]}
						/>
					) : null}
				</HStack>
			))}
		</DisclosureGroup>
	);
}

export function SettingFieldRow({
	field,
	draft,
	onOpenContainerSelect,
	disabled = false
}: SettingFieldRowProps) {
	const lockCaption = useDraft(draft, (s) => fieldLockCaption(s, field.key));
	const mixedGroups = useDraft(draft, (s) => s.mixed[field.key]);
	const hasValue = useDraft(draft, (s) => s.values[field.key] !== undefined);
	const isReadOnly = useDraft(draft, (s) => fieldIsReadOnly(s, field.key));
	const isDisabled = disabled || isReadOnly;

	if (mixedGroups !== undefined && mixedGroups.length > 0 && !hasValue) {
		return (
			<MixedSettingFieldRow
				field={field}
				groups={mixedGroups}
				lockCaption={lockCaption}
				canEdit={!isDisabled && lockCaption === undefined}
				onSelectValue={(value) => draft.getState().setValue(field.key, value)}
			/>
		);
	}

	if (lockCaption !== undefined) {
		return (
			<VStack alignment="leading" spacing={6} modifiers={[disabledModifier(true)]}>
				<SettingFieldControl
					field={field}
					draft={draft}
					onOpenContainerSelect={onOpenContainerSelect}
				/>
				<Label
					title={lockCaption}
					systemImage="lock.fill"
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				/>
			</VStack>
		);
	}

	if (isDisabled) {
		return (
			<VStack alignment="leading" spacing={0} modifiers={[disabledModifier(true)]}>
				<SettingFieldControl
					field={field}
					draft={draft}
					onOpenContainerSelect={onOpenContainerSelect}
				/>
			</VStack>
		);
	}

	return (
		<SettingFieldControl
			field={field}
			draft={draft}
			onOpenContainerSelect={onOpenContainerSelect}
		/>
	);
}

function SettingFieldControl({ field, draft, onOpenContainerSelect }: SettingFieldRowProps) {
	const value = useDraft(draft, (s) => s.values[field.key] ?? '');
	const networkNames = useDraft(draft, (s) => s.networkNames);
	const setValue = (next: string) => draft.getState().setValue(field.key, next);
	const type = field.type;

	switch (type.kind) {
		case 'boolean':
			return (
				<Toggle isOn={settingBool(value)} onIsOnChange={(isOn) => setValue(String(isOn))}>
					<VStack alignment="leading" spacing={2}>
						<Text>{field.label}</Text>
						{field.description ? (
							<Text
								modifiers={[
									font({ textStyle: 'caption' }),
									foregroundStyle({ type: 'hierarchical', style: 'secondary' })
								]}
							>
								{field.description}
							</Text>
						) : null}
					</VStack>
				</Toggle>
			);
		case 'number':
			return (
				<FormNumberField
					title={field.label}
					placeholder="0"
					text={value}
					onChangeText={setValue}
					minValue={field.minValue}
					maxValue={field.maxValue}
					helper={numberFieldHelper(field)}
				/>
			);
		case 'password':
			return (
				<FormSecureField
					title={field.label}
					placeholder="Secret value"
					text={value}
					onChangeText={setValue}
					helper={field.description}
				/>
			);
		case 'select': {
			const selection = type.options.includes(value) ? value : (type.options[0] ?? '');
			return (
				<FormPicker
					title={field.label}
					selection={selection}
					onSelectionChange={setValue}
					options={type.options.map((option) => ({ label: optionLabel(option), value: option }))}
					helper={field.description}
				/>
			);
		}
		case 'networkSelect':
			return (
				<FormPicker
					title={field.label}
					selection={value}
					onSelectionChange={setValue}
					options={networkOptions(networkNames, value).map((option) => ({
						label: option === '' ? 'Auto' : option,
						value: option
					}))}
					helper={field.description}
				/>
			);
		case 'cron':
			return <SettingScheduleField field={field} draft={draft} />;
		case 'text':
		case 'textarea': {
			const isMultiline = type.kind === 'textarea';
			return (
				<FormTextField
					title={field.label}
					placeholder="Value"
					text={value}
					onChangeText={setValue}
					autocapitalization="never"
					autocorrectionDisabled
					axis={isMultiline ? 'vertical' : 'horizontal'}
					lineLimit={isMultiline ? { min: 3, max: 10 } : undefined}
					monospaced={isMultiline}
					helper={field.description}
					layout={field.stacked ? 'stacked' : 'automatic'}
				/>
			);
		}
		case 'containerMultiSelect':
			return (
				<Button onPress={() => onOpenContainerSelect(field)} modifiers={[buttonStyle('plain')]}>
					<HStack modifiers={[contentShape(shapes.rectangle())]}>
						<LabeledContent label={field.label}>
							<Text>{excludedCountLabel(value)}</Text>
						</LabeledContent>
						<DisclosureChevron />
					</HStack>
				</Button>
			);
	}
}

function SettingsSection({
	section,
	draft,
	disabled,
	onOpenContainerSelect
}: {
	section: SettingsSectionDef;
	draft: EnvironmentSettingsDraft;
	disabled: boolean;
	onOpenContainerSelect: (field: SettingFieldDef) => void;
}) {
	const values = useDraft(draft, (s) => s.values);
	const mixed = useDraft(draft, (s) => s.mixed);
	const visible = section.fields.filter((field) => isFieldVisible(field, values, mixed));
	if (visible.length === 0) return null;
	return (
		<Section title={section.title}>
			{visible.map((field) => (
				<SettingFieldRow
					key={field.key}
					field={field}
					draft={draft}
					disabled={disabled}
					onOpenContainerSelect={onOpenContainerSelect}
				/>
			))}
		</Section>
	);
}

export function SettingsSectionsView({
	sections,
	draft,
	draftToken,
	disabled = false
}: {
	sections: SettingsSectionDef[];
	draft: EnvironmentSettingsDraft;
	draftToken: string;
	disabled?: boolean;
}) {
	const environmentID = useDraft(draft, (s) => s.environmentID);
	const openContainerSelect = useOpenContainerMultiSelect(environmentID, draftToken);
	return (
		<>
			{sections.map((section) => (
				<SettingsSection
					key={section.id}
					section={section}
					draft={draft}
					disabled={disabled}
					onOpenContainerSelect={openContainerSelect}
				/>
			))}
		</>
	);
}

export function SettingsErrorLayout({
	draft,
	children
}: {
	draft: EnvironmentSettingsDraft;
	children: ReactNode;
}) {
	const error = useDraft(draft, (s) => s.formError);
	return <FormErrorLayout error={error}>{children}</FormErrorLayout>;
}

export function SaveBarClearanceSection({
	afterFooterlessSection = false
}: {
	afterFooterlessSection?: boolean;
}) {
	return <SettingsSaveBarSpacer afterFooterlessSection={afterFooterlessSection} />;
}

export function SettingsCategoryView({
	category,
	environmentID,
	environmentName,
	readOnly = false
}: {
	category: SettingsCategoryDef;
	readOnly?: boolean;
	environmentID?: string;
	environmentName?: string;
}) {
	const model = useSettingsCategory(category, environmentID, environmentName);
	const { draft } = model;
	return (
		<>
			<Stack.Screen options={{ title: category.title, headerLargeTitleEnabled: false }} />
			<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
				<Host style={{ flex: 1 }}>
					<SettingsErrorLayout draft={draft}>
						<Form modifiers={[refreshable(model.load)]}>
							<AgentScopeRow draft={draft} />
							<SettingsSectionsView
								sections={category.sections}
								disabled={readOnly || !model.hasLoaded || model.isLoading || model.isSaving}
								draft={draft}
								draftToken={model.draftToken}
							/>
							<SaveBarClearanceSection afterFooterlessSection />
						</Form>
					</SettingsErrorLayout>
				</Host>
				{model.isLoading && !model.hasLoaded ? (
					<View
						pointerEvents="none"
						style={{
							position: 'absolute',
							top: 0,
							left: 0,
							right: 0,
							bottom: 0,
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<ArcaneLoadingView label="Loading…" />
					</View>
				) : null}
				<SettingsSaveBar
					hasChanges={model.hasChanges}
					canSave={!readOnly}
					isSaving={model.isSaving}
					isInteractionDisabled={model.isLoading}
					onSave={model.save}
					onRevert={model.revert}
				/>
			</View>
		</>
	);
}

export function ContainerMultiSelectView({
	title,
	selection,
	onSelectionChange,
	containers
}: {
	title: string;
	selection: string;
	onSelectionChange: (selection: string) => void;
	containers: string[];
}) {
	const accent = useAccentColor();
	const [search, setSearch] = useState('');
	const rows = containerSelectRows(containers, selection);
	const displayedRows = filterContainerSelectRows(rows, search);
	const selected = selectedContainerNames(selection);

	return (
		<>
			<Stack.Screen
				options={{
					title,
					headerLargeTitleEnabled: false,
					headerSearchBarOptions: {
						placeholder: 'Search containers',
						hideWhenScrolling: false,
						onChangeText: (event) => setSearch(event.nativeEvent.text),
						onCancelButtonPress: () => setSearch('')
					}
				}}
			/>
			<Host style={{ flex: 1 }}>
				<List>
					{rows.length === 0 ? (
						<ContentUnavailableView
							title="No Containers"
							systemImage="shippingbox"
							description="Running containers will appear here to exclude from this job."
						/>
					) : (
						<Section
							footer={
								<Text>Selected containers are skipped by this job. Names are matched exactly.</Text>
							}
						>
							<List.ForEach
								data={displayedRows}
								keyExtractor={(row) => row.name}
								estimatedItemSize={44}
							>
								{({ item: row }) => (
									<Button
										onPress={() => onSelectionChange(toggleContainerSelection(selection, row.name))}
										modifiers={[buttonStyle('plain')]}
									>
										<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
											<VStack alignment="leading" spacing={2}>
												<Text modifiers={[foregroundStyle(colors.label)]}>{row.name}</Text>
												{!row.isRunning ? (
													<Text
														modifiers={[
															font({ textStyle: 'caption' }),
															foregroundStyle({ type: 'hierarchical', style: 'secondary' })
														]}
													>
														Not running
													</Text>
												) : null}
											</VStack>
											<Spacer minLength={12} />
											{selected.has(row.name) ? (
												<Image
													systemName="checkmark"
													modifiers={[font({ weight: 'semibold' }), foregroundStyle(accent)]}
												/>
											) : null}
										</HStack>
									</Button>
								)}
							</List.ForEach>
						</Section>
					)}
				</List>
			</Host>
		</>
	);
}

export function ContainerMultiSelectScreen() {
	const params = useLocalSearchParams<ContainerMultiSelectParams>();
	const draft = registeredSettingsDraft(params.draft);
	if (!draft) {
		return (
			<ContainerMultiSelectView
				title={params.title ?? 'Excluded Containers'}
				selection=""
				onSelectionChange={() => {}}
				containers={[]}
			/>
		);
	}
	return (
		<BoundContainerMultiSelect
			draft={draft}
			field={params.field ?? ''}
			title={params.title ?? 'Excluded Containers'}
		/>
	);
}

function BoundContainerMultiSelect({
	draft,
	field,
	title
}: {
	draft: EnvironmentSettingsDraft;
	field: string;
	title: string;
}) {
	const selection = useDraft(draft, (s) => s.values[field] ?? '');
	const containers = useDraft(draft, (s) => s.runningContainers);
	return (
		<ContainerMultiSelectView
			title={title}
			selection={selection}
			onSelectionChange={(next) => draft.getState().setValue(field, next)}
			containers={containers}
		/>
	);
}
