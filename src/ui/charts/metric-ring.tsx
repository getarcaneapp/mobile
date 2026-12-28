import { useEffect, useRef } from 'react';
import { useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { springConfig, timingConfig } from '@/theme/motion';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';

import { RingShape } from './ring-shape';

export function MetricRing({
	progress,
	tint,
	size = 18,
	lineWidth = 3,
	motion = 'gauge',
	identity
}: {
	progress: number;
	tint: string;
	size?: number;
	lineWidth?: number;
	motion?: 'follow' | 'gauge';
	identity?: string;
}) {
	const reduceMotion = useReduceMotion();
	const clamped = Math.min(Math.max(progress, 0), 1);
	const value = useSharedValue(clamped);
	const shown = useRef({ identity, progress: clamped });

	useEffect(() => {
		const previous = shown.current;
		shown.current = { identity, progress: clamped };
		if (previous.identity === identity && previous.progress === clamped) return;
		if (reduceMotion || previous.identity !== identity) value.set(clamped);
		else if (motion === 'gauge')
			value.set(
				withSpring(clamped, springConfig(Motion.gauge.response, Motion.gauge.dampingFraction))
			);
		else value.set(withTiming(clamped, timingConfig(Motion.follow)));
	}, [clamped, identity, motion, reduceMotion, value]);

	return <RingShape value={value} tint={tint} size={size} lineWidth={lineWidth} />;
}
