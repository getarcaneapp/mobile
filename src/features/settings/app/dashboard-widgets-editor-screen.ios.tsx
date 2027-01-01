import { Button, HStack, List, Section, Spacer, Text } from '@expo/ui/swift-ui';
import {
	accessibilityLabel,
	buttonStyle,
	contentShape,
	environment,
	font,
	foregroundStyle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { isCreatedWidget } from '@/features/dashboard/custom-widgets';
import {
	widgetAppearance,
	widgetLabel,
	type DashboardWidgetEntry
} from '@/features/dashboard/dashboard-widgets';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { RowIcon } from '@/ui/components/row-icon';
import { Image } from '@/ui/components/swiftui-image';
import { Host } from '@/ui/host';

import { useDashboardWidgetsEditor } from './use-dashboard-widgets-editor';

function WidgetRow({
	entry,
	onEdit
}: {
	entry: DashboardWidgetEntry;
	onEdit: (id: string) => void;
}) {
	const { systemImage, tint } = widgetAppearance(entry);
	const title = widgetLabel(entry);
	return (
		<HStack spacing={12}>
			<RowIcon systemImage={systemImage} tint={systemColors[tint]} size={30} />
			<Text>{title}</Text>
			<Spacer minLength={0} />
			{entry.custom && isCreatedWidget(entry.custom) ? (
				<Button
					onPress={() => onEdit(entry.id)}
					modifiers={[buttonStyle('borderless'), accessibilityLabel(`Edit ${title}`)]}
				>
					<Image systemName="pencil" modifiers={[font({ textStyle: 'title3' })]} />
				</Button>
			) : null}
		</HStack>
	);
}

export function DashboardWidgetsEditorScreen() {
	const accent = useAccentColor();
	const { layout, createWidget, editWidget } = useDashboardWidgetsEditor();
	return (
		<>
			<Stack.Screen options={{ title: 'Dashboard', headerLargeTitleEnabled: false }} />
			{layout.canCreate ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						icon="plus"
						accessibilityLabel="New Widget"
						onPress={createWidget}
					/>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				<List modifiers={[environment('editMode', 'active')]}>
					<Section header={<Text>Shown</Text>}>
						<List.ForEach
							onMove={layout.move}
							onDelete={(indices) =>
								layout.hide(
									indices.flatMap((index) => {
										const entry = layout.visible[index];
										return entry ? [entry.id] : [];
									})
								)
							}
						>
							{layout.visible.map((entry) => (
								<HStack key={`shown.${entry.id}`}>
									<WidgetRow entry={entry} onEdit={editWidget} />
								</HStack>
							))}
						</List.ForEach>
					</Section>
					{layout.availableSections.map((section) => (
						<Section key={section.id} title={section.title}>
							{section.entries.map((entry) => (
								<Button
									key={`hidden.${entry.id}`}
									onPress={() => layout.show(entry.id)}
									modifiers={[buttonStyle('plain')]}
								>
									<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
										<WidgetRow entry={entry} onEdit={editWidget} />
										<Image
											systemName="plus.circle.fill"
											modifiers={[
												foregroundStyle(systemColors.green),
												font({ textStyle: 'title3' })
											]}
										/>
									</HStack>
								</Button>
							))}
						</Section>
					))}
					{layout.isCustomized ? (
						<Section>
							<Button
								label="Reset to Defaults"
								systemImage="arrow.counterclockwise"
								onPress={layout.reset}
							/>
						</Section>
					) : null}
				</List>
			</Host>
		</>
	);
}
