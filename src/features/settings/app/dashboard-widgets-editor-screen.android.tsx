import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { isCreatedWidget } from '@/features/dashboard/custom-widgets';
import {
	widgetAppearance,
	widgetLabel,
	type DashboardWidgetEntry
} from '@/features/dashboard/dashboard-widgets';
import { colors, systemColors } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { M3Section, TextButtonRow } from '../shared/android-material';
import { AndroidToolbar } from '../shared/android-toolbar';
import { useDashboardWidgetsEditor } from './use-dashboard-widgets-editor';

function WidgetRow({ entry, children }: { entry: DashboardWidgetEntry; children?: ReactNode }) {
	const { systemImage, tint } = widgetAppearance(entry);
	const title = widgetLabel(entry);
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 12,
				minHeight: 56,
				paddingLeft: 16,
				paddingRight: 8
			}}
		>
			<RowIcon systemImage={systemImage} tint={systemColors[tint]} size={30} />
			<Text numberOfLines={1} style={[m3Type.bodyLarge, { flex: 1, color: colors.label }]}>
				{title}
			</Text>
			{children}
		</View>
	);
}

function IconAction({
	icon,
	label,
	color,
	disabled,
	onPress
}: {
	icon: string;
	label: string;
	color: string;
	disabled?: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			accessibilityRole="button"
			accessibilityLabel={label}
			android_ripple={{ color: colors.separator as string, borderless: true, radius: 20 }}
			style={{
				width: 40,
				height: 40,
				alignItems: 'center',
				justifyContent: 'center',
				opacity: disabled ? 0.3 : 1
			}}
		>
			<Icon name={icon} size={22} color={color} />
		</Pressable>
	);
}

function EditAction({
	entry,
	onEdit
}: {
	entry: DashboardWidgetEntry;
	onEdit: (id: string) => void;
}) {
	if (!entry.custom || !isCreatedWidget(entry.custom)) return null;
	return (
		<IconAction
			icon="pencil"
			label={`Edit ${widgetLabel(entry)}`}
			color={colors.secondaryLabel as string}
			onPress={() => onEdit(entry.id)}
		/>
	);
}

export function DashboardWidgetsEditorScreen() {
	const { layout, createWidget, editWidget } = useDashboardWidgetsEditor();
	const last = layout.visible.length - 1;
	return (
		<>
			<Stack.Screen options={{ title: 'Dashboard' }} />
			<AndroidToolbar
				items={
					layout.canCreate
						? [
								{
									kind: 'button',
									id: 'create',
									icon: 'plus',
									label: 'New Widget',
									onPress: createWidget
								}
							]
						: []
				}
			/>
			<ScrollView
				contentInsetAdjustmentBehavior="automatic"
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 24 }}
			>
				<M3Section title="Shown">
					{layout.visible.map((entry, index) => {
						const title = widgetLabel(entry);
						return (
							<WidgetRow key={`shown.${entry.id}`} entry={entry}>
								<EditAction entry={entry} onEdit={editWidget} />
								<IconAction
									icon="chevron.up"
									label={`Move ${title} up`}
									color={colors.secondaryLabel as string}
									disabled={index === 0}
									onPress={() => layout.moveBy(entry.id, -1)}
								/>
								<IconAction
									icon="chevron.down"
									label={`Move ${title} down`}
									color={colors.secondaryLabel as string}
									disabled={index === last}
									onPress={() => layout.moveBy(entry.id, 1)}
								/>
								<IconAction
									icon="minus.circle.fill"
									label={`Hide ${title}`}
									color={m3.error as string}
									onPress={() => layout.hide([entry.id])}
								/>
							</WidgetRow>
						);
					})}
				</M3Section>
				{layout.availableSections.map((section) => (
					<M3Section key={section.id} title={section.title}>
						{section.entries.map((entry) => (
							<WidgetRow key={`hidden.${entry.id}`} entry={entry}>
								<EditAction entry={entry} onEdit={editWidget} />
								<IconAction
									icon="plus.circle.fill"
									label={`Show ${widgetLabel(entry)}`}
									color={systemColors.green}
									onPress={() => layout.show(entry.id)}
								/>
							</WidgetRow>
						))}
					</M3Section>
				))}
				{layout.isCustomized ? (
					<M3Section>
						<TextButtonRow title="Reset to Defaults" onPress={layout.reset} />
					</M3Section>
				) : null}
			</ScrollView>
		</>
	);
}
