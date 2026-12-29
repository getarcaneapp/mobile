import { useEffect, useEffectEvent } from 'react';
import { BackHandler } from 'react-native';

export function useHardwareBack(isActive: boolean, onBack: () => void) {
	const handleBack = useEffectEvent(onBack);
	useEffect(() => {
		if (!isActive) return;
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			handleBack();
			return true;
		});
		return () => subscription.remove();
	}, [isActive]);
}
