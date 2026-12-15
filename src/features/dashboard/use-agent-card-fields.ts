import { friendlyErrorMessage } from '@/core/errors';
import { Keys, useStoredString } from '@/core/storage';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import {
	accountFieldsPatch,
	accountHiddenFields,
	decodeHiddenFields,
	toggleHiddenField,
	type AgentCardField,
	type AgentCardFieldID
} from './agent-card-fields';

let saveQueue: Promise<void> = Promise.resolve();

function saveAccountHiddenFields(hiddenColumns: string[]) {
	const { client, currentUser } = useClientManager.getState();
	if (!client || !currentUser) return;
	const patch = accountFieldsPatch(currentUser.preferences, hiddenColumns);
	useClientManager.setState({
		currentUser: {
			...currentUser,
			preferences: {
				...currentUser.preferences,
				tablePreferences: {
					...currentUser.preferences?.tablePreferences,
					...patch.tablePreferences
				}
			}
		}
	});
	saveQueue = saveQueue.then(() =>
		sendAccountHiddenFields(client, currentUser.id, currentUser.preferences, patch)
	);
}

async function sendAccountHiddenFields(
	client: ArcaneClient,
	userID: string,
	previous: User['preferences'],
	patch: ReturnType<typeof accountFieldsPatch>
) {
	try {
		await client.rest.put('auth/me/profile', {
			body: { preferences: patch },
			decode: User.decode
		});
	} catch (error) {
		const latest = useClientManager.getState().currentUser;
		if (latest?.id === userID) {
			useClientManager.setState({ currentUser: { ...latest, preferences: previous } });
		}
		showToast(Toasts.error(friendlyErrorMessage(error)));
	}
}

export function useAgentCardFields(fields: AgentCardField[]) {
	const serverURL = useClientManager((s) => s.serverURL);
	const usesAccount = useClientManager(
		(s) => s.apiGeneration === 'v3' && s.currentUser !== undefined
	);
	const preferences = useClientManager((s) => s.currentUser?.preferences);
	const [stored, setStored] = useStoredString(
		`${Keys.dashboardHiddenAgentFields}.${serverURL}`,
		''
	);
	const hidden = usesAccount ? accountHiddenFields(preferences) : decodeHiddenFields(stored);

	const toggle = (id: AgentCardFieldID) => {
		const next = toggleHiddenField(hidden, id);
		if (usesAccount) saveAccountHiddenFields(next);
		else setStored(JSON.stringify(next));
	};

	return {
		fields: fields.map((field) => ({ ...field, visible: !hidden.includes(field.id) })),
		isVisible: (id: AgentCardFieldID) => !hidden.includes(id),
		toggle
	};
}

export type AgentCardFieldsModel = ReturnType<typeof useAgentCardFields>;
