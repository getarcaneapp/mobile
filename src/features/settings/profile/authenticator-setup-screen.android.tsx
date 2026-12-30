import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { FormTextField } from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListItem } from '@/ui/material/list';

import { M3Section, TextButtonRow } from '../shared/android-material';
import { RecoveryCodesView } from './recovery-codes-screen';
import { useAuthenticatorSetup } from './use-authenticator-setup';

function Notice({ message, color }: { message: string; color: string }) {
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
			<Icon name="exclamationmark.triangle" size={20} color={color} />
			<Text style={[m3Type.bodyMedium, { color, flex: 1 }]}>{message}</Text>
		</View>
	);
}

export function AuthenticatorSetupScreen() {
	const model = useAuthenticatorSetup();
	if (model.recoveryCodes) return <RecoveryCodesView codes={model.recoveryCodes} />;
	if (!model.enrollment) return null;
	return (
		<>
			<Stack.Screen options={{ title: 'Add Authenticator App' }} />
			<ScrollView
				keyboardShouldPersistTaps="handled"
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 24 }}
			>
				{model.unencryptedWarning ? (
					<M3Section>
						<Notice message={model.unencryptedWarning} color={systemColors.orange} />
					</M3Section>
				) : null}
				<M3Section>
					<MaterialListItem
						headline="Open in Authenticator App"
						icon="arrow.up.right.square"
						iconColor={m3.primary}
						onPress={model.openAuthenticatorApp}
					/>
					<MaterialListItem
						headline="Copy Setup Key"
						icon="doc.on.doc"
						iconColor={m3.primary}
						onPress={model.copySetupKey}
					/>
				</M3Section>
				<M3Section title="Verify">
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
					<TextButtonRow
						title="Verify Code"
						onPress={model.verify}
						disabled={model.verifyDisabled}
					/>
					{model.errorMessage ? (
						<Notice message={model.errorMessage} color={systemColors.red} />
					) : null}
				</M3Section>
				<M3Section title="Set Up on Another Device">
					<View style={{ alignItems: 'center', gap: 16, padding: 16 }}>
						<Image
							source={{ uri: model.qrCodeURI }}
							accessibilityLabel="QR code for your authenticator app"
							style={{
								width: 224,
								height: 224,
								borderWidth: 12,
								borderColor: 'white',
								borderRadius: Radius.nested,
								backgroundColor: 'white'
							}}
						/>
						<Text
							selectable
							style={[
								m3Type.bodyMedium,
								{ color: colors.label, fontFamily: monoFamily, textAlign: 'center' }
							]}
						>
							{model.enrollment.secret}
						</Text>
					</View>
				</M3Section>
			</ScrollView>
		</>
	);
}
