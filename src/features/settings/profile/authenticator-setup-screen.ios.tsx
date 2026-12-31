import { Host } from '@/ui/host';
import {
	Button,
	Form,
	HStack,
	Label,
	NavigationStack,
	ProgressView,
	Section,
	Spacer,
	Text,
	Toolbar,
	ToolbarItem
} from '@expo/ui/swift-ui';
import {
	accessibilityLabel,
	background,
	disabled,
	font,
	foregroundStyle,
	frame,
	navigationBarTitleDisplayMode,
	navigationTitle,
	padding,
	resizable,
	shapes,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { FormTextField } from '@/ui/components/form-fields';
import { Image } from '@/ui/components/swiftui-image';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { ToastHost } from '@/ui/toast';

import { RecoveryCodesView } from './recovery-codes-screen';
import { useAuthenticatorSetup } from './use-authenticator-setup';

export function AuthenticatorSetupScreen() {
	const model = useAuthenticatorSetup();
	if (model.recoveryCodes) return <RecoveryCodesView codes={model.recoveryCodes} />;
	if (!model.enrollment) return null;
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle('Add Authenticator App'),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							{model.unencryptedWarning ? (
								<Section>
									<Label
										title={model.unencryptedWarning}
										systemImage="exclamationmark.triangle.fill"
										modifiers={[
											font({ textStyle: 'callout' }),
											foregroundStyle(systemColors.orange)
										]}
									/>
								</Section>
							) : null}
							<Section>
								<Button onPress={model.openAuthenticatorApp}>
									<Label title="Open in Authenticator App" systemImage="arrow.up.right.square" />
								</Button>
								<Button onPress={model.copySetupKey}>
									<Label title="Copy Setup Key" systemImage="doc.on.doc" />
								</Button>
							</Section>
							<Section title="Verify">
								<FormTextField
									title="Code"
									placeholder="6-digit code"
									text={model.code}
									onChangeText={model.setCode}
									keyboardType="numeric"
									textContentType="oneTimeCode"
									autocapitalization="never"
									autocorrectionDisabled
								/>
								<Button
									label="Verify Code"
									onPress={model.verify}
									modifiers={[disabled(model.verifyDisabled)]}
								/>
								{model.errorMessage ? (
									<Label
										title={model.errorMessage}
										systemImage="exclamationmark.triangle"
										modifiers={[foregroundStyle(systemColors.red)]}
									/>
								) : null}
							</Section>
							<Section title="Set Up on Another Device">
								<HStack>
									<Spacer />
									<Image
										uiImage={model.qrCodeURI}
										modifiers={[
											resizable(),
											frame({ width: 200, height: 200 }),
											padding({ all: 12 }),
											background('white', shapes.roundedRectangle({ cornerRadius: Radius.nested })),
											accessibilityLabel('QR code for your authenticator app')
										]}
									/>
									<Spacer />
								</HStack>
								<Text
									modifiers={[
										font({ textStyle: 'footnote', design: 'monospaced' }),
										textSelection(true)
									]}
								>
									{model.enrollment.secret}
								</Text>
							</Section>
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.close} />
							</ToolbarItem>
							{model.isVerifying ? (
								<ToolbarItem placement="confirmationAction">
									<ProgressView />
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
