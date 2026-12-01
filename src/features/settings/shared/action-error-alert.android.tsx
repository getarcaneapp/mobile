import { useEffect, useLayoutEffect, useRef } from 'react';

import { showToast, Toasts } from '@/ui/toast';

export function ActionErrorAlert({
	message,
	onDismiss
}: {
	title: string;
	message: string | undefined;
	onDismiss: () => void;
}) {
	const dismiss = useRef(onDismiss);
	useLayoutEffect(() => {
		dismiss.current = onDismiss;
	});
	useEffect(() => {
		if (message === undefined) return;
		showToast(Toasts.error(message));
		dismiss.current();
	}, [message]);
	return null;
}
