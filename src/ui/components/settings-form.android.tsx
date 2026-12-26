import { Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { CronExpression } from '@/features/jobs/cron-expression';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup, MaterialSectionHeader } from '@/ui/material/list';

import { ArcaneLoadingView } from './arcane-loading-view';
import { FormNumberField, FormPicker, FormSecureField, FormTextField } from './form-fields';
import { GroupedFlashList, groupPosition } from './grouped-flash-list';
import { m3 } from './material-colors';
import {
	draftHasChanges,
	scopeOfflineCaption,
	scopePickerOptions,
	useDraft,
	isFieldVisible,
	registeredSettingsDraft,
	type EnvironmentSettingsDraft,
	fieldLockCaption
} from './settings-form-draft';
import {
	useOpenContainerMultiSelect,
	type ContainerMultiSelectParams
} from './settings-form-navigation';
import {
	SettingsSaveBar,
	settingsSaveBarHeight as settingsSaveBarClearance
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
import { m3Type } from './type-scale';
import { useSettingsCategory } from './use-settings-category';
import { M3Switch } from '@/ui/material/switch';

function Divider() {
	return <View style={{ height: 1, marginLeft: 16, backgroundColor: colors.separator }} />;
}

type MixedSettingGroup = { value: string; label: string; agents: string[] };

export function AgentScopeRow({ draft }: { draft: EnvironmentSettingsDraft }) {
	const options = useDraft(draft, (s) => s.scopeOptions);
	const scope = useDraft(draft, (s) => s.scope);
	const hasChanges = useDraft(draft, draftHasChanges);
	const isLoading = useDraft(draft, (s) => s.isLoading);
	const isSaving = useDraft(draft, (s) => s.isSaving);
	if (!options.length) return null;
	const isDisabled = hasChanges || isLoading || isSaving;
	return (
		<View style={{ paddingTop: 16 }}>
			<MaterialListGroup>
				<View
					pointerEvents={isDisabled ? 'none' : 'auto'}
					accessibilityState={{ disabled: isDisabled }}
					style={{ opacity: isDisabled ? 0.38 : 1 }}
				>
					<FormPicker
						title="Applying settings for"
						selection={scope}
						onSelectionChange={(value) => draft.getState().setScope(value)}
						options={scopePickerOptions(options)}
						helper={scopeOfflineCaption(options)}
					/>
				</View>
			</MaterialListGroup>
		</View>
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
	const [expanded, setExpanded] = useState(false);

	return (
		<View>
			<Pressable
				onPress={() => setExpanded((current) => !current)}
				accessibilityRole="button"
				accessibilityState={{ expanded }}
				android_ripple={{ color: colors.separator as string }}
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 12,
					minHeight: 56,
					paddingHorizontal: 16,
					paddingVertical: 10
				}}
			>
				<View style={{ flex: 1, gap: 2 }}>
					<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{field.label}</Text>
					{field.description ? (
						<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
							{field.description}
						</Text>
					) : null}
				</View>
				<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>Mixed</Text>
				<Icon
					name={expanded ? 'chevron.up' : 'chevron.down'}
					size={20}
					color={m3.onSurfaceVariant}
				/>
			</Pressable>
			{lockCaption !== undefined ? (
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 6,
						paddingHorizontal: 16,
						paddingBottom: 12
					}}
				>
					<Icon name="lock.fill" size={14} color={colors.secondaryLabel} />
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{lockCaption}</Text>
				</View>
			) : null}
			{expanded
				? groups.map((group) => (
						<View key={group.value}>
							<View style={{ height: 1, marginLeft: 24, backgroundColor: colors.separator }} />
							<View
								style={{
									flexDirection: 'row',
									alignItems: 'center',
									gap: 12,
									paddingLeft: 24,
									paddingRight: 16,
									paddingVertical: 10
								}}
							>
								<View style={{ flex: 1, gap: 2 }}>
									<Text style={[m3Type.titleSmall, { color: colors.label }]}>{group.label}</Text>
									<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
										{group.agents.join(', ')}
									</Text>
								</View>
								{canEdit ? (
									<Pressable
										onPress={() => onSelectValue(group.value)}
										accessibilityRole="button"
										accessibilityLabel={`Use ${group.label} for all agents`}
										android_ripple={{ color: colors.separator as string }}
										style={{
											minHeight: 36,
											paddingHorizontal: 14,
											borderRadius: 18,
											borderCurve: 'continuous',
											alignItems: 'center',
											justifyContent: 'center',
											overflow: 'hidden',
											backgroundColor: m3.secondaryContainer
										}}
									>
										<Text style={[m3Type.labelLarge, { color: m3.onSecondaryContainer }]}>
											Use for all
										</Text>
									</Pressable>
								) : null}
							</View>
						</View>
					))
				: null}
		</View>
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

	if (mixedGroups !== undefined && mixedGroups.length > 0 && !hasValue) {
		return (
			<MixedSettingFieldRow
				field={field}
				groups={mixedGroups}
				lockCaption={lockCaption}
				canEdit={!disabled && lockCaption === undefined}
				onSelectValue={(value) => draft.getState().setValue(field.key, value)}
			/>
		);
	}

	if (lockCaption !== undefined) {
		return (
			<View accessibilityState={{ disabled: true }}>
				<View pointerEvents="none" style={{ opacity: 0.38 }}>
					<SettingFieldControl
						field={field}
						draft={draft}
						onOpenContainerSelect={onOpenContainerSelect}
					/>
				</View>
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 6,
						paddingHorizontal: 16,
						paddingBottom: 12
					}}
				>
					<Icon name="lock.fill" size={14} color={colors.secondaryLabel} />
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{lockCaption}</Text>
				</View>
			</View>
		);
	}

	if (disabled) {
		return (
			<View pointerEvents="none" style={{ opacity: 0.5 }} accessibilityState={{ disabled: true }}>
				<SettingFieldControl
					field={field}
					draft={draft}
					onOpenContainerSelect={onOpenContainerSelect}
				/>
			</View>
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
		case 'boolean': {
			const isOn = settingBool(value);
			return (
				<Pressable
					onPress={() => setValue(String(!isOn))}
					accessibilityRole="switch"
					accessibilityState={{ checked: isOn }}
					android_ripple={{ color: colors.separator as string }}
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 16,
						minHeight: 56,
						paddingHorizontal: 16,
						paddingVertical: 8
					}}
				>
					<View style={{ flex: 1, gap: 2 }}>
						<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{field.label}</Text>
						{field.description ? (
							<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
								{field.description}
							</Text>
						) : null}
					</View>
					<M3Switch
						value={isOn}
						onValueChange={(next) => setValue(String(next))}
						accessibilityLabel={field.label}
					/>
				</Pressable>
			);
		}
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
		case 'text':
		case 'textarea': {
			const isMultiline = type.kind === 'textarea';
			const isCode = type.kind !== 'text';
			return (
				<FormTextField
					title={field.label}
					placeholder={isCode && !isMultiline ? '* * * * *' : 'Value'}
					text={value}
					onChangeText={setValue}
					autocapitalization="never"
					autocorrectionDisabled
					axis={isMultiline ? 'vertical' : 'horizontal'}
					lineLimit={isMultiline ? { min: 3, max: 10 } : undefined}
					monospaced={isCode}
					helper={type.kind === 'cron' ? CronExpression.readable(value) : field.description}
					layout={field.stacked ? 'stacked' : 'automatic'}
				/>
			);
		}
		case 'containerMultiSelect':
			return (
				<Pressable
					onPress={() => onOpenContainerSelect(field)}
					accessibilityRole="button"
					android_ripple={{ color: colors.separator as string }}
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 16,
						minHeight: 56,
						paddingHorizontal: 16
					}}
				>
					<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>{field.label}</Text>
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
						{excludedCountLabel(value)}
					</Text>
					<Icon name="chevron.right" size={18} color={colors.secondaryLabel} />
				</Pressable>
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
		<View>
			<MaterialSectionHeader title={section.title} />
			<MaterialListGroup>
				{visible.map((field, index) => (
					<Fragment key={field.key}>
						{index > 0 ? <Divider /> : null}
						<SettingFieldRow
							field={field}
							draft={draft}
							disabled={disabled}
							onOpenContainerSelect={onOpenContainerSelect}
						/>
					</Fragment>
				))}
			</MaterialListGroup>
		</View>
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

export function SettingsErrorSection({ draft }: { draft: EnvironmentSettingsDraft }) {
	const error = useDraft(draft, (s) => s.errorMessage);
	if (!error) return null;
	return (
		<View style={{ paddingTop: 16 }}>
			<MaterialListGroup>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
					<Icon name="exclamationmark.triangle" size={22} color={systemColors.red} />
					<Text style={[m3Type.bodyMedium, { color: systemColors.red, flex: 1 }]}>{error}</Text>
				</View>
			</MaterialListGroup>
		</View>
	);
}

export function SaveBarClearanceSection() {
	return <View style={{ height: settingsSaveBarClearance }} />;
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
	const [refreshing, setRefreshing] = useState(false);
	const { draft } = model;
	return (
		<>
			<Stack.Screen options={{ title: category.title }} />
			<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
				<ScrollView
					contentContainerStyle={{ paddingBottom: 16 }}
					keyboardShouldPersistTaps="handled"
					refreshControl={
						<RefreshControl
							refreshing={refreshing}
							onRefresh={() => {
								setRefreshing(true);
								void model.load().finally(() => setRefreshing(false));
							}}
						/>
					}
				>
					<AgentScopeRow draft={draft} />
					<SettingsSectionsView
						sections={category.sections}
						disabled={readOnly || !model.hasLoaded || model.isLoading || model.isSaving}
						draft={draft}
						draftToken={model.draftToken}
					/>
					<SettingsErrorSection draft={draft} />
					<SaveBarClearanceSection />
				</ScrollView>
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
	const [search, setSearch] = useState('');
	const rows = containerSelectRows(containers, selection);
	const displayedRows = filterContainerSelectRows(rows, search);
	const selected = selectedContainerNames(selection);

	return (
		<>
			<Stack.Screen
				options={{
					title,
					headerSearchBarOptions: {
						placeholder: 'Search containers',
						onChangeText: (event) => setSearch(event.nativeEvent.text),
						onCancelButtonPress: () => setSearch('')
					}
				}}
			/>
			{rows.length === 0 ? (
				<View
					style={{
						flex: 1,
						alignItems: 'center',
						justifyContent: 'center',
						padding: 32,
						gap: 8,
						backgroundColor: colors.systemGroupedBackground
					}}
				>
					<Icon name="shippingbox" size={44} color={colors.secondaryLabel} />
					<Text style={[m3Type.titleLarge, { color: colors.label, textAlign: 'center' }]}>
						No Containers
					</Text>
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, textAlign: 'center' }]}>
						Running containers will appear here to exclude from this job.
					</Text>
				</View>
			) : (
				<GroupedFlashList
					data={displayedRows.map((row, index) => ({
						key: row.name,
						type: 'container',
						row,
						grouped: groupPosition(index, displayedRows.length)
					}))}
					extraData={selection}
					renderEntry={(entry) => (
						<>
							{!entry.grouped.isFirst ? <Divider /> : null}
							<Pressable
								onPress={() =>
									onSelectionChange(toggleContainerSelection(selection, entry.row.name))
								}
								accessibilityRole="checkbox"
								accessibilityState={{ checked: selected.has(entry.row.name) }}
								android_ripple={{ color: colors.separator as string }}
								style={{
									flexDirection: 'row',
									alignItems: 'center',
									gap: 12,
									minHeight: 56,
									paddingHorizontal: 16,
									paddingVertical: 8
								}}
							>
								<View style={{ flex: 1, gap: 2 }}>
									<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{entry.row.name}</Text>
									{!entry.row.isRunning ? (
										<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
											Not running
										</Text>
									) : null}
								</View>
								{selected.has(entry.row.name) ? (
									<Icon name="checkmark" size={22} color={m3.primary} />
								) : null}
							</Pressable>
						</>
					)}
					footer={
						<Text
							style={[
								m3Type.bodySmall,
								{ color: colors.secondaryLabel, paddingHorizontal: 32, paddingTop: 6 }
							]}
						>
							Selected containers are skipped by this job. Names are matched exactly.
						</Text>
					}
					contentContainerStyle={{ paddingVertical: 12 }}
				/>
			)}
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
