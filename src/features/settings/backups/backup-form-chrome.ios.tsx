import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Button, Form, NavigationStack, Toolbar, ToolbarItem } from '@expo/ui/swift-ui';
import {
	disabled as disabledModifier,
	navigationTitle,
	type ModifierConfig
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { noFormError, type FormError } from '@/ui/components/form-error-state';
import { ToastHost } from '@/ui/toast';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

export type BackupFormConfirm = { label: string; disabled: boolean; onPress: () => void };

export function BackupFormChrome({
	title,
	presentation,
	confirm,
	onCancel,
	disabled = false,
	formModifiers = [],
	error,
	children
}: {
	title: string;
	presentation: 'push' | 'sheet';
	confirm?: BackupFormConfirm;
	onCancel?: () => void;
	disabled?: boolean;
	formModifiers?: ModifierConfig[];
	error?: FormError;
	children: ReactNode;
}) {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const accent = useAccentColor();
	const modifiers = [...formModifiers, disabledModifier(disabled)];

	if (presentation === 'push') {
		return (
			<>
				<Stack.Screen options={{ title, headerLargeTitleEnabled: error === undefined }} />
				{confirm ? (
					<AppToolbar placement="right" tintColor={accent}>
						<Stack.Toolbar.Button
							variant="plain"
							style={{ fontWeight: '600' }}
							disabled={confirm.disabled || disabled}
							onPress={confirm.onPress}
						>
							{confirm.label}
						</Stack.Toolbar.Button>
					</AppToolbar>
				) : null}
				<Host style={{ flex: 1 }}>
					<FormErrorLayout error={error ?? noFormError}>
						<Form modifiers={modifiers}>{children}</Form>
					</FormErrorLayout>
				</Host>
			</>
		);
	}

	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<FormErrorLayout error={error ?? noFormError}>
							<Form modifiers={[...sheetGlassModifiers(), navigationTitle(title), ...modifiers]}>
								{children}
							</Form>
						</FormErrorLayout>
						<Toolbar.Content>
							{onCancel ? (
								<ToolbarItem placement="cancellationAction">
									<Button label="Cancel" onPress={onCancel} />
								</ToolbarItem>
							) : null}
							{confirm ? (
								<ToolbarItem placement="confirmationAction">
									<Button
										label={confirm.label}
										onPress={confirm.onPress}
										modifiers={[disabledModifier(confirm.disabled || disabled), ...toolbarSymbol]}
									/>
								</ToolbarItem>
							) : null}
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
