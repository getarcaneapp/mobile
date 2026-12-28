import { useEffect, useId, useLayoutEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { DeleteConfirmationCard } from './card';
import {
	ROOT_CONFIRMATION_HOST,
	clearDeleteConfirmation,
	registerSheetConfirmationHost,
	releaseConfirmationHost,
	useDeleteConfirmationPresenter
} from './presenter';

export function DeleteConfirmationHost({ hostID = ROOT_CONFIRMATION_HOST }: { hostID?: string }) {
	const request = useDeleteConfirmationPresenter((s) => s.request);
	const isMine = request?.hostID === hostID;
	useEffect(() => {
		if (hostID === ROOT_CONFIRMATION_HOST) return;
		return () => releaseConfirmationHost(hostID);
	}, [hostID]);
	return (
		<View pointerEvents={isMine ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
			{request && isMine ? (
				<DeleteConfirmationCard
					key={request.id}
					config={request.config}
					onResolved={(action) => {
						action?.();
						if (action && (request.config.dismissOnConfirm ?? true)) request.onConfirmDismiss();
						clearDeleteConfirmation();
					}}
				/>
			) : null}
		</View>
	);
}

export function SheetConfirmationHost() {
	const hostID = useId();
	useLayoutEffect(() => registerSheetConfirmationHost(hostID), [hostID]);
	return <DeleteConfirmationHost hostID={hostID} />;
}
