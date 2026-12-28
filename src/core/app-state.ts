import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

function subscribe(onChange: () => void) {
	const subscription = AppState.addEventListener('change', onChange);
	return () => subscription.remove();
}

const isActive = () => AppState.currentState === 'active';
const isNotBackground = () => AppState.currentState !== 'background';

export function useAppIsActive(): boolean {
	return useSyncExternalStore(subscribe, isActive);
}

export function useIsNotBackground(): boolean {
	return useSyncExternalStore(subscribe, isNotBackground);
}
