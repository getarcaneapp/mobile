import { useNavigation } from 'expo-router';

export function useDismissScreen() {
	const navigation = useNavigation();
	return () => {
		if (navigation.isFocused() && navigation.canGoBack()) navigation.goBack();
	};
}
