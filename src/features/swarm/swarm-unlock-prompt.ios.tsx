import { Alert, Button, SecureField, Text } from '@expo/ui/swift-ui';

import { AlertAnchor } from '@/ui/components/alert-anchor';
import { useSyncedNativeText } from '@/ui/components/synced-native-text';

import type { SwarmUnlockModel } from './use-swarm-unlock';

function UnlockKeyField({
	value,
	onChangeText
}: {
	value: string;
	onChangeText: (text: string) => void;
}) {
	const { state, onTextChange } = useSyncedNativeText(value, onChangeText);
	return <SecureField text={state} placeholder="Unlock key" onTextChange={onTextChange} />;
}

export function SwarmUnlockPrompt({ unlock }: { unlock: SwarmUnlockModel }) {
	return (
		<Alert
			title="Unlock Swarm"
			isPresented={unlock.isPresented}
			onIsPresentedChange={unlock.setIsPresented}
		>
			<AlertAnchor />
			<Alert.Actions>
				<UnlockKeyField value={unlock.key} onChangeText={unlock.setKey} />
				<Button label="Unlock" onPress={unlock.commit} />
				<Button label="Cancel" role="cancel" onPress={unlock.cancel} />
			</Alert.Actions>
			<Alert.Message>
				<Text>Enter the key shown when autolock was enabled.</Text>
			</Alert.Message>
		</Alert>
	);
}
