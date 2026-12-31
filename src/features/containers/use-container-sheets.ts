import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { nonEmptyLines } from '@/core/text';
import { hasPermission } from '@/core/auth/permissions';
import { isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import { useChangedSinceOpen, useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

function useDismissOnContextChange(environmentID: EnvironmentID, onDismiss: () => void) {
	const generation = useClientManager((s) => s.clientGeneration);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const initial = useRef({ generation, activeEnvironmentID });
	const dismiss = useEffectEvent(onDismiss);
	useEffect(() => {
		if (generation !== initial.current.generation) dismiss();
		else if (
			activeEnvironmentID !== initial.current.activeEnvironmentID &&
			activeEnvironmentID !== environmentID
		)
			dismiss();
	}, [generation, activeEnvironmentID, environmentID]);
}

export function useContainerCommit(environmentID: EnvironmentID, containerID: string) {
	const router = useRouter();
	const [repository, setRepository] = useState('');
	const [tag, setTag] = useState('latest');
	const [comment, setComment] = useState('');
	const [author, setAuthor] = useState('');
	const [changes, setChanges] = useState('');
	const [pause, setPause] = useState(true);
	const [busy, setBusy] = useState(false);
	const controller = useRef<AbortController | undefined>(undefined);
	useClientManager((s) => s.accessGeneration);
	const canCommit = useClientManager(() => hasPermission('images:commit', environmentID));

	const hasChanges = useChangedSinceOpen({ repository, tag, comment, author, changes, pause });
	const leave = useUnsavedChanges(hasChanges);
	useDismissOnContextChange(environmentID, leave);
	useEffect(() => () => controller.current?.abort(), []);

	const commit = async () => {
		const client = useClientManager.getState().client;
		if (!client || !hasPermission('images:commit', environmentID)) return;
		const generation = useClientManager.getState().clientGeneration;
		const abort = new AbortController();
		controller.current = abort;
		setBusy(true);
		const run = async () => {
			await client.withSignal(abort.signal).containers.commit({
				envID: environmentID,
				id: containerID,
				body: {
					repository,
					tag,
					comment,
					author,
					changes: nonEmptyLines(changes),
					noPause: !pause
				}
			});
			if (abort.signal.aborted || generation !== useClientManager.getState().clientGeneration)
				return;
			useResourceMutationStore.getState().markChanged('images', environmentID);
			showToast(Toasts.success('Image created'));
			leave();
		};
		const handleError = (error: unknown) => {
			if (!isCancellation(error) && !abort.signal.aborted)
				showToast(Toasts.error(error instanceof Error ? error.message : String(error)));
		};
		await withCleanup(
			async () => {
				try {
					await run();
				} catch (error) {
					handleError(error);
				}
			},
			() => setBusy(false)
		);
	};

	return {
		fields: { repository, tag, comment, author, changes, pause },
		set: { setRepository, setTag, setComment, setAuthor, setChanges, setPause },
		busy,
		canSubmit: !busy && repository.trim() !== '' && canCommit,
		commit: () => void commit(),
		cancel: () => router.back()
	};
}

export function useContainerCompose(environmentID: EnvironmentID, containerIDs: string[]) {
	const router = useRouter();
	const [content, setContent] = useState('');
	const [hadClient] = useState(() => useClientManager.getState().client !== undefined);
	const [loading, setLoading] = useState(hadClient);
	const [error, setError] = useState(hadClient ? undefined : 'Connect to a server to continue.');
	const generation = useClientManager((s) => s.clientGeneration);
	useDismissOnContextChange(environmentID, () => router.back());
	const ids = containerIDs.join(',');

	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const abort = new AbortController();
		void client
			.withSignal(abort.signal)
			.containers.generateCompose({
				envID: environmentID,
				body: { containerIds: ids.split(',').filter((id) => id !== '') }
			})
			.then((response) => {
				setContent(response.composeContent);
				setLoading(false);
			})
			.catch((e: unknown) => {
				if (abort.signal.aborted || isCancellation(e)) return;
				setLoading(false);
				setError(e instanceof Error ? e.message : String(e));
			});
		return () => abort.abort();
	}, [environmentID, ids, generation]);

	return { content, setContent, loading, error, done: () => router.back() };
}
