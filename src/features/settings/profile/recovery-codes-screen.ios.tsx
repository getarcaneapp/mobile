import { Host } from '@/ui/host';
import { Button, Label, List, NavigationStack, Section, Text } from '@expo/ui/swift-ui';
import {
	background,
	buttonStyle,
	controlSize,
	font,
	foregroundStyle,
	frame,
	listStyle,
	navigationBarTitleDisplayMode,
	navigationTitle,
	padding,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ToastHost } from '@/ui/toast';

import { useRecoveryCodes, useRecoveryCodesPayload } from './use-recovery-codes';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

export function RecoveryCodesScreen() {
	return <RecoveryCodesView codes={useRecoveryCodesPayload()} />;
}

export function RecoveryCodesView({ codes }: { codes: string[] }) {
	const model = useRecoveryCodes(codes);
	const insets = useSafeAreaInsets();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<List
						modifiers={[
							...sheetGlassModifiers(),
							listStyle('insetGrouped'),
							navigationTitle('Save Recovery Codes'),
							navigationBarTitleDisplayMode('inline')
						]}
					>
						<Section>
							<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
								Save these codes somewhere secure. They will not be shown again.
							</Text>
						</Section>
						<Section title="Recovery Codes">
							{codes.map((code) => (
								<Text
									key={code}
									modifiers={[
										font({ textStyle: 'body', design: 'monospaced' }),
										textSelection(true)
									]}
								>
									{code}
								</Text>
							))}
						</Section>
						<Section>
							<Button onPress={model.copyAll}>
								<Label title="Copy All Codes" systemImage="doc.on.doc" />
							</Button>
						</Section>
					</List>
				</NavigationStack>
			</Host>
			<Host matchContents={{ vertical: true }} style={{ width: '100%' }}>
				<Button
					label="I've Saved These Codes"
					onPress={model.confirmSaved}
					modifiers={[
						buttonStyle('borderedProminent'),
						controlSize('large'),
						frame({ maxWidth: Infinity }),
						padding({ top: 16, leading: 16, trailing: 16, bottom: 16 + insets.bottom }),
						background({ type: 'material', material: 'bar' })
					]}
				/>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
