import type { ReactElement } from 'react';
import { Platform } from 'react-native';

import { SheetConfirmationHost } from '@/ui/components/delete-confirmation';

export function sheetScreenLayout({
	children,
	options
}: {
	children: ReactElement;
	options: { presentation?: string };
}) {
	if (Platform.OS !== 'ios') return children;
	const isSheet = options.presentation !== undefined && options.presentation !== 'card';
	return (
		<>
			{children}
			{isSheet ? <SheetConfirmationHost /> : null}
		</>
	);
}
