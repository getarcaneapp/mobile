import {
	Button,
	HStack,
	ProgressView,
	Section,
	Spacer,
	Text,
	ToolbarItem
} from '@expo/ui/swift-ui';
import { accessibilityLabel, disabled, scaleEffect } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { AppToolbar } from '@/ui/components/toolbar';

import { saveActionState, type DiscardChangesProps, type SaveToolbarProps } from './save-action';

export function SaveToolbar({
	title = 'Save',
	onSave,
	children,
	...action
}: SaveToolbarProps & { children?: ReactNode }) {
	const { isVisible, saveDisabled } = saveActionState(action);
	if (!isVisible && !children) return null;
	return (
		<AppToolbar>
			{children}
			{!isVisible ? null : action.isSaving ? (
				<Stack.Toolbar.View>
					<ActivityIndicator accessibilityLabel="Saving" />
				</Stack.Toolbar.View>
			) : (
				<Stack.Toolbar.Button disabled={saveDisabled} onPress={onSave}>
					{title}
				</Stack.Toolbar.Button>
			)}
		</AppToolbar>
	);
}

export function SaveToolbarItem({ title = 'Save', onSave, ...action }: SaveToolbarProps) {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const { saveDisabled } = saveActionState(action);
	return (
		<ToolbarItem placement="confirmationAction">
			{action.isSaving ? (
				<ProgressView modifiers={[scaleEffect(0.8), accessibilityLabel('Saving')]} />
			) : (
				<Button
					label={title}
					onPress={onSave}
					modifiers={[disabled(saveDisabled), ...toolbarSymbol]}
				/>
			)}
		</ToolbarItem>
	);
}

export function DiscardChangesRow({ onDiscard, ...action }: DiscardChangesProps) {
	const { discardDisabled } = saveActionState(action);
	if (!action.hasChanges) return null;
	return (
		<Button role="destructive" onPress={onDiscard} modifiers={[disabled(discardDisabled)]}>
			<HStack>
				<Spacer />
				<Text>Discard Changes</Text>
				<Spacer />
			</HStack>
		</Button>
	);
}

export function DiscardChangesSection(props: DiscardChangesProps) {
	if (!props.hasChanges) return null;
	return (
		<Section>
			<DiscardChangesRow {...props} />
		</Section>
	);
}
