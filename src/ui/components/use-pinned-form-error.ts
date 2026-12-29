import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AccessibilityInfo, useWindowDimensions } from 'react-native';

const maximumHeightFraction = 0.25;

export function usePinnedFormError(message: string, announces: boolean) {
	useEffect(() => {
		if (!announces) return;
		void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
		AccessibilityInfo.announceForAccessibility(message);
	}, [message, announces]);
	return { maximumHeight: Math.round(useWindowDimensions().height * maximumHeightFraction) };
}
