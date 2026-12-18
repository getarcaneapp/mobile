import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useDashboardStreamStore } from '@/stores/dashboard-stream-store';

import { freshnessLabel } from './dashboard-logic';

const tickIntervalMs = 60_000;

export function useFreshnessLabel(lastRefreshAt: number | undefined): string | undefined {
	const streamUpdatedAt = useDashboardStreamStore((s) => s.lastUpdatedAt);
	const lastUpdatedAt =
		streamUpdatedAt !== undefined && lastRefreshAt !== undefined
			? Math.max(streamUpdatedAt, lastRefreshAt)
			: (streamUpdatedAt ?? lastRefreshAt);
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
