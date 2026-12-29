import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';

import type { FederatedCredential } from '@/sdk/models/federated/FederatedCredential';
import { useClientManager } from '@/stores/client-manager';

import { settingsPayloads } from '../shared/settings-routes';

export type FederatedCredentialDetailPayload = { credential: FederatedCredential };

export function useFederatedCredentialDetail(): FederatedCredential | undefined {
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<FederatedCredentialDetailPayload>(token);
	const stack = useNavigation();
	const clientGeneration = useClientManager((s) => s.clientGeneration);
	const initialGeneration = useRef(clientGeneration);

	useEffect(() => {
		if (clientGeneration !== initialGeneration.current && stack.canGoBack()) stack.goBack();
	}, [clientGeneration, stack]);

	return payload?.credential;
}
