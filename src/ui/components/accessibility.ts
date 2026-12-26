import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { accessibilitySetting } from './accessibility-setting';

const reduceMotion = accessibilitySetting({
	read: () => AccessibilityInfo.isReduceMotionEnabled(),
	listen: (change) => void AccessibilityInfo.addEventListener('reduceMotionChanged', change)
});
const reduceTransparency = accessibilitySetting({
	read: () => AccessibilityInfo.isReduceTransparencyEnabled(),
	listen: (change) => void AccessibilityInfo.addEventListener('reduceTransparencyChanged', change)
});

export function useReduceMotion(): boolean {
	const atLaunch = useReducedMotion();
	return useSyncExternalStore(reduceMotion.subscribe, reduceMotion.current) ?? atLaunch;
}

export function useReduceTransparency(): boolean {
	return useSyncExternalStore(reduceTransparency.subscribe, reduceTransparency.current) ?? false;
}

export function useIsDark(): boolean {
	return useColorScheme() === 'dark';
}

export const groupedHex = {
	light: {
		systemBackground: '#FFFFFF',
		systemGroupedBackground: '#F2F2F7',
		secondarySystemGroupedBackground: '#FFFFFF',
		tertiarySystemGroupedBackground: '#F2F2F7'
	},
	dark: {
		systemBackground: '#000000',
		systemGroupedBackground: '#000000',
		secondarySystemGroupedBackground: '#1C1C1E',
		tertiarySystemGroupedBackground: '#2C2C2E'
	}
} as const;

export const secondaryHex = { light: '#3C3C43', dark: '#EBEBF5' } as const;
