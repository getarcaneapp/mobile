import { useEffect, useState } from 'react';

export type DemoBannerProps = {
	endsAt: number;
	onEnd: () => void;
	placement?: 'accessory' | 'card';
};

export function useRemainingSeconds(endsAt: number) {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);
	return Math.max(0, (endsAt - now) / 1000);
}

export function formatRemaining(seconds: number) {
	const total = Math.round(seconds);
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} remaining`;
}
