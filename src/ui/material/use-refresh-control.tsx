import { useState, type ReactElement } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';

import { m3 } from '@/ui/components/material-colors';

export function useRefreshControl(refresh: () => Promise<void>): ReactElement<RefreshControlProps> {
	const [refreshing, setRefreshing] = useState(false);
	return (
		<RefreshControl
			refreshing={refreshing}
			colors={[m3.primary as string]}
			onRefresh={() => {
				setRefreshing(true);
				void refresh().finally(() => setRefreshing(false));
			}}
		/>
	);
}
