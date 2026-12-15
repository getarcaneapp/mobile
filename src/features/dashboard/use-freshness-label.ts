import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { freshnessLabel } from './dashboard-logic';

const tickIntervalMs = 60_000;

export function useFreshnessLabel(lastUpdatedAt: number | undefined): string | undefined {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (lastUpdatedAt === undefined) return;
		const tick = () => setNow(Date.now());
		const timer = setInterval(tick, tickIntervalMs);
		const subscription = AppState.addEventListener('change', (phase) => {
			if (phase === 'active') tick();
		});
		return () => {
			clearInterval(timer);
			subscription.remove();
		};
	}, [lastUpdatedAt]);
	return freshnessLabel(lastUpdatedAt, Math.max(now, lastUpdatedAt ?? 0));
}
