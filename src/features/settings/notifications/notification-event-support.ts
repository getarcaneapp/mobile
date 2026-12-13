import { useEffect, useState } from 'react';

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { useClientManager } from '@/stores/client-manager';

import {
	noNotificationEventSupport,
	notificationEventSupport,
	type NotificationEventSupport
} from './notification-event-types';

async function loadSupport(client: ArcaneClient): Promise<NotificationEventSupport> {
	try {
		const settings = await client.settings.getSettings({ envID: '0' });
		return notificationEventSupport(new Set(settings.map((setting) => setting.key)));
	} catch {
		return noNotificationEventSupport;
	}
}

export function useNotificationEventSupport(): NotificationEventSupport {
	const client = useClientManager((s) => s.client);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const [support, setSupport] = useState(noNotificationEventSupport);
	useEffect(() => {
		if (!client || !isV3) {
			setSupport(noNotificationEventSupport);
			return;
		}
		let cancelled = false;
		void loadSupport(client).then((value) => {
			if (!cancelled) setSupport(value);
		});
		return () => {
			cancelled = true;
		};
	}, [client, isV3]);
	return support;
}
