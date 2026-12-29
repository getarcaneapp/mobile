import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AccessibilityInfo, useWindowDimensions } from 'react-native';

const maximumHeightFraction = 0.25;

export function usePinnedFormError(message: string) {
	useEffect(() => {
		void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
		AccessibilityInfo.announceForAccessibility(message);
	}, [message]);
	return { maximumHeight: Math.round(useWindowDimensions().height * maximumHeightFraction) };
}
