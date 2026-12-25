import { useIsFocused, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';

export function RootRedirect({ href }: { href: Href }) {
	const router = useRouter();
	const isFocused = useIsFocused();
	useEffect(() => {
		if (isFocused) router.replace(href);
	}, [href, isFocused, router]);
	return null;
}
