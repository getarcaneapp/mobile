import type { ImperativeRouter } from 'expo-router';

export function closeScreen(router: Pick<ImperativeRouter, 'back' | 'canGoBack' | 'replace'>) {
	if (router.canGoBack()) router.back();
	else router.replace('/');
}
