import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { BackHandler } from 'react-native';

export function useHardwareBack(isActive: boolean, onBack: () => void) {
	const isListening = useIsFocused() && isActive;
	const handleBack = useEffectEvent(onBack);
	useEffect(() => {
		if (!isListening) return;
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			handleBack();
			return true;
		});
		return () => subscription.remove();
	}, [isListening]);
}
