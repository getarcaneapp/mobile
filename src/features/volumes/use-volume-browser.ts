import {
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState
} from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { localizedStandardCompare } from '@/core/list-sort-order';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { FileEntry } from '@/sdk/models/volume/Browse';
import { Permission } from '@/sdk/models/role/Permission';
import { ArcaneError } from '@/sdk/errors/ArcaneError';
import { useClientManager } from '@/stores/client-manager';

import { useDebounced } from '@/features/containers/hooks';

import { containsCaseInsensitive } from './volume-model';
import { useVolumeNavigation } from './volume-routes';

type LoadedFolder = { path: string; entries: FileEntry[] };

export function pathSegments(path: string): string[] {
	return path.split('/').filter((part) => part.trim() !== '');
}

async function fetchVolumeEntries(params: {
	client: ArcaneClient;
	environmentID: EnvironmentID;
	volumeName: string;
	requestedPath: string;
	generation: number;
	loadGeneration: { current: number };
	currentPathRef: { current: string };
	setLoaded: (value: LoadedFolder) => void;
	setErrorMessage: (value: string) => void;
	setBrowseUnsupported: (value: boolean) => void;
}) {
	const { client, environmentID, volumeName, requestedPath, generation, loadGeneration } = params;
	try {
		const nextEntries = await client.volumes.browse({
			envID: environmentID,
			name: volumeName,
			path: requestedPath
		});
		if (loadGeneration.current !== generation || requestedPath !== params.currentPathRef.current)
			return;
		params.setLoaded({ path: requestedPath, entries: nextEntries });
	} catch (error) {
		if (loadGeneration.current !== generation || isCancellation(error)) return;
		if (requestedPath === '/' && error instanceof ArcaneError && error.kind === 'notFound') {
			params.setBrowseUnsupported(true);
		}
		params.setErrorMessage(friendlyErrorMessage(error));
		params.setLoaded({ path: requestedPath, entries: [] });
	}
}

export function useVolumeBrowser(environmentID: EnvironmentID, volumeName: string) {
	const nav = useVolumeNavigation();
	const [segments, setSegments] = useState<string[]>([]);
	const [loaded, setLoaded] = useState<LoadedFolder>({ path: '/', entries: [] });
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [browseUnsupported, setBrowseUnsupported] = useState(false);
	const [searchText, setSearchText] = useState('');
	const debouncedSearchText = useDebounced(searchText, 200);
	const loadGeneration = useRef(0);
	const canReadVolumes = usePermission(Permission.Volumes.read, environmentID);
	const usesWorkspace = useClientManager((s) => s.apiGeneration === 'v3') && canReadVolumes;

	const currentPath = segments.length === 0 ? '/' : `/${segments.join('/')}`;
	const showsLoadedPath = loaded.path === currentPath;
	const entries = useMemo(
		() => (showsLoadedPath ? loaded.entries : []),
		[showsLoadedPath, loaded.entries]
	);
	const entriesRef = useRef(entries);
	const currentPathRef = useRef(currentPath);
	useLayoutEffect(() => {
		entriesRef.current = entries;
		currentPathRef.current = currentPath;
	});

	const displayedEntries = useMemo(() => {
		const query = debouncedSearchText.trim();
		const filtered =
			query === ''
				? entries
				: entries.filter((entry) => containsCaseInsensitive(entry.name, query));
		return [...filtered].sort((lhs, rhs) => {
			if (lhs.isDirectory !== rhs.isDirectory) return lhs.isDirectory ? -1 : 1;
			return localizedStandardCompare(lhs.name, rhs.name);
		});
	}, [entries, debouncedSearchText]);

	const loadEntries = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		loadGeneration.current += 1;
		const generation = loadGeneration.current;
		const requestedPath = currentPathRef.current;
		if (entriesRef.current.length === 0) setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			() =>
				fetchVolumeEntries({
					client,
					environmentID,
					volumeName,
					requestedPath,
					generation,
					loadGeneration,
					currentPathRef,
					setLoaded,
					setErrorMessage,
					setBrowseUnsupported
				}),
			() => {
				if (loadGeneration.current === generation) setIsLoading(false);
			}
		);
	}, [environmentID, volumeName]);

	useEffect(() => {
		if (!usesWorkspace) void loadEntries();
	}, [currentPath, loadEntries, usesWorkspace]);

	useEffect(
		() => () => {
			loadGeneration.current += 1;
		},
		[]
	);

	const canManageFiles = canReadVolumes;

	const redirectToWorkspace = useEffectEvent(() =>
		nav.replaceWithWorkspace(environmentID, volumeName)
	);

	useEffect(() => {
		if (usesWorkspace || (browseUnsupported && canReadVolumes)) redirectToWorkspace();
	}, [usesWorkspace, browseUnsupported, canReadVolumes]);

	return {
		environmentID,
		volumeName,
		segments,
		currentPath,
		title: currentPath === '/' ? volumeName : currentPath,
		entries,
		displayedEntries,
		isLoading: isLoading || !showsLoadedPath,
		errorMessage,
		searchText,
		setSearchText,
		canManageFiles,
		loadEntries,
		goUp: () => setSegments((s) => s.slice(0, -1)),
		goToRoot: () => setSegments([]),
		goToSegment: (index: number) => setSegments((s) => s.slice(0, index + 1)),
		openDirectory: (entry: FileEntry) => setSegments((s) => [...s, entry.name]),
		applyPathInput: (input: string) => setSegments(pathSegments(input)),
		openFile: (entry: FileEntry) => nav.openFileDetail(environmentID, volumeName, entry),
		openWorkspace: () => nav.openWorkspace(environmentID, volumeName)
	};
}

export type VolumeBrowserModel = ReturnType<typeof useVolumeBrowser>;
