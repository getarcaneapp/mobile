import { useEffect, useRef, useState } from 'react';

import { useDeploymentProgressStore } from '@/stores/deployment-progress-store';
import { useOperationStore } from '@/stores/operation-store';
import type { InstallStreamStatus } from '@/ui/components/install-stream.types';

const running: InstallStreamStatus = { kind: 'running' };

export function useDeploymentProgressSheet() {
	const title = useOperationStore((s) => s.operation?.title ?? '');
	const status = useOperationStore((s) => s.operation?.status ?? running);
	const hasServices = useDeploymentProgressStore((s) => s.isLoading || s.order.length > 0);
	const [wantsLog, setWantsLog] = useState(false);
	const isFinished = useRef(false);

	useEffect(
		() => () => {
			if (isFinished.current) useOperationStore.getState().acknowledge();
		},
		[]
	);

	return {
		title,
		status,
		showsLog: wantsLog || !hasServices,
		canToggleLog: hasServices,
		toggleLog: () => setWantsLog((shown) => !shown),
		cancel: () => useOperationStore.getState().cancel(),
		finish: () => {
			isFinished.current = true;
		},
		retry:
			status.kind === 'failure'
				? () => {
						useOperationStore.getState().retry();
					}
				: undefined
	};
}

export type DeploymentProgressSheetModel = ReturnType<typeof useDeploymentProgressSheet>;

export type DeploymentProgressSheetProps = { onHide: () => void };

const noLines: never[] = [];

export const useOperationLines = () => useOperationStore((s) => s.operation?.lines ?? noLines);
