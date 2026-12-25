import { useLocalSearchParams, useRouter } from 'expo-router';
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState
} from 'react';
import { AppState } from 'react-native';

import { useAdvancedFeatures } from '@/core/advanced-features';
import { hasPermission, usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { RemoteDataLimits } from '@/core/networking/remote-data-limits';
import { cachedClient } from '@/core/networking/use-cached-client';
import { withCleanup } from '@/core/with-cleanup';
import { storage } from '@/core/storage';
import {
	assembleWorkspaceFolders,
	mergeWorkspaceFolder,
	workspaceFolderChain,
	workspaceServerPath,
	type WorkspaceFolderListing
} from '@/core/workspace-folders';
import { composeDraftStore } from '@/features/compose/compose-draft-storage';
import {
	composeFileDraftKey,
	draftAccountID,
	envFileDraftKey,
	makeProjectDraftScope,
	managedFileDraftKey,
	type SavedFileDraft
} from '@/features/compose/model/compose-draft-store';
import { ComposeDocumentError } from '@/features/compose/model/compose-errors';
import { makeComposePreviewSession } from '@/features/compose/model/compose-preview-session';
import {
	canStageRevision,
	type HistoryProject,
	restoreFields,
	supportsHistory
} from '@/features/compose/model/project-revisions';
import type { ProjectRevisionDetail } from '@/sdk/models/project/ProjectRevision';
import { ProjectDraftReview } from '@/features/compose/model/project-draft-snapshot';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { ArcaneTimeoutError } from '@/sdk/errors/ArcaneError';
import type { DeployOptions, ProjectDetails } from '@/sdk/models/project/Project';
import type { ProjectFile, ProjectFileChange } from '@/sdk/models/project/ProjectFiles';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useProjectDeploymentStore } from '@/stores/project-deployment-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import type { CodeEditorJumpTarget } from '@/ui/components/code-editor';
import {
	useDeleteConfirmation,
	useItemDeleteConfirmation
} from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import {
	childrenByParent,
	changedSince,
	decodeDestination,
	draftPersistence,
	formatFileBytes,
	isProtectedEntry,
	limitWorkspaceFiles,
	projectWorkspaceLoadTimeoutMs,
	ProjectFileWorkspaceHelpers,
	sameDestination,
	type ManagedProjectFileEntry,
	type ProjectFileDialog,
	type ProjectFileDialogResult,
	type ProjectFilesDestination
} from './project-files-model';
import { projectDisplayName } from './project-model';
import { projectCache, useProjectNavigation } from './project-routes';

export const projectFilesConfirmationHost = 'project-files';

export type ProjectValidationError = {
	message: string;
	line?: number;
	column?: number;
	target: { kind: 'compose' } | { kind: 'managedFile'; path: string };
};

type PendingFileDrafts = {
	compose?: SavedFileDraft;
	env?: SavedFileDraft;
	managed: Record<string, SavedFileDraft>;
};

const draftPersistDelayMs = 300;

const overrideNames = [
	'compose.override.yml',
	'compose.override.yaml',
	'docker-compose.override.yml',
	'docker-compose.override.yaml'
];

function isSessionCurrent(sessionIdentity: string | undefined, envID: string) {
	return (
		sessionIdentity === useClientManager.getState().cacheSessionIdentity &&
		useClientManager.getState().acceptsEnvironmentContext(envID)
	);
}

async function fetchWorkspace(client: ArcaneClient, envID: string, projectID: string, path = '') {
	const controller = new AbortController();
	const deadline = { expired: false };
	const timer = setTimeout(() => {
		deadline.expired = true;
		controller.abort();
	}, projectWorkspaceLoadTimeoutMs);
	try {
		const workspace = await client
			.withSignal(controller.signal)
			.projects.workspace({ envID, projectID, path });
		return {
			...limitWorkspaceFiles(
				workspace.files,
				RemoteDataLimits.maximumCollectionItems,
				workspace.fileTreeTruncated
			),
			fileTreeRevision: workspace.fileTreeRevision
		};
	} catch (error) {
		if (deadline.expired) throw new ArcaneTimeoutError('Project files took too long to load.');
		throw error;
	} finally {
		clearTimeout(timer);
	}
}

type FolderListingResult =
	| (WorkspaceFolderListing<ProjectFile> & { error?: undefined })
	| { path: string; error: unknown };

function fetchFolderListing(
	client: ArcaneClient,
	envID: string,
	projectID: string,
	path: string
): Promise<FolderListingResult> {
	return fetchWorkspace(client, envID, projectID, path).then(
		(workspace) => ({ path, files: workspace.files, truncated: workspace.truncated }),
		(error: unknown) => ({ path, error })
	);
}

const isListing = (
	result: FolderListingResult
): result is WorkspaceFolderListing<ProjectFile> & { error?: undefined } =>
	result.error === undefined;

type FolderState = 'loading' | 'loaded' | 'failed';

async function fetchWorkspaceTree(
	client: ArcaneClient,
	envID: string,
	projectID: string,
	folderStates: Record<string, FolderState>
) {
	const workspace = await fetchWorkspace(client, envID, projectID);
	const isIncremental = (await client.apiGeneration()) === 'v3';
	const requested = isIncremental ? Object.keys(folderStates).filter((path) => path !== '') : [];
	const listings = await Promise.all(
		requested.map((path) => fetchFolderListing(client, envID, projectID, path))
	);
	const assembled = assembleWorkspaceFolders([
		{ path: '', files: workspace.files, truncated: workspace.truncated },
		...listings.filter(isListing)
	]);
	return { workspace, isIncremental, assembled };
}

const workspaceFileText = (file: { content?: string }) => file.content ?? '';

async function loadWorkspaceFileText(
	client: ArcaneClient,
	envID: string,
	projectID: string,
	relativePath: string
): Promise<{ content: string } | { error: unknown }> {
	try {
		const file = await client.projects.workspaceFile({ envID, projectID, relativePath });
		return { content: workspaceFileText(file) };
	} catch (error) {
		return { error };
	}
}

type ProjectLock = 'archived' | 'gitOps';

function projectLockFor(
	project: { isArchived: boolean; gitOpsManagedBy?: string; gitOpsSyncMode?: string } | undefined
): ProjectLock | undefined {
	if (project?.isArchived) return 'archived';
	if (project?.gitOpsManagedBy !== undefined && project.gitOpsSyncMode !== 'bidirectional')
		return 'gitOps';
	return undefined;
}

const lockReasons: Record<ProjectLock, string> = {
	archived: 'Archived projects are read-only.',
	gitOps: 'GitOps-managed files are read-only, except .env.'
};

export function useProjectFilesWorkspace() {
	const router = useRouter();
	const nav = useProjectNavigation();
	const {
		envID = '0',
		projectID = '',
		selection
	} = useLocalSearchParams<{ envID?: string; projectID?: string; selection?: string }>();
	const [initialProject] = useState(() => projectCache.get(envID, projectID));
	const [sessionIdentity] = useState(() => useClientManager.getState().cacheSessionIdentity);
	const [draftScope] = useState(() => {
		const state = useClientManager.getState();
		return makeProjectDraftScope(
			state.serverOrigin(),
			draftAccountID(state.currentUser, state.isDemoActive),
			envID,
			projectID
		);
	});
	useClientManager((s) => s.accessGeneration);
	const currentSession = useClientManager((s) => s.cacheSessionIdentity);

	const [selected, setSelected] = useState<ProjectFilesDestination>(() =>
		decodeDestination(selection)
	);
	const [projectName, setProjectName] = useState(
		initialProject ? projectDisplayName(initialProject) : ''
	);
	const [composeFileName, setComposeFileName] = useState('compose.yml');
	const [historyProject, setHistoryProject] = useState<HistoryProject>();
	const [restored, setRestored] = useState<ProjectRevisionDetail>();
	const v3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canRead = usePermission(Permission.Projects.read, envID);
	const [composeContent, setComposeContent] = useState('');
	const [envContent, setEnvContent] = useState('');
	const [originalComposeContent, setOriginalComposeContent] = useState('');
	const [originalEnvContent, setOriginalEnvContent] = useState('');
	const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
	const [composeRelatedPaths, setComposeRelatedPaths] = useState<Set<string>>(new Set());
	const [fileTreeRevision, setFileTreeRevision] = useState<string>();
	const [incremental, setIncremental] = useState(false);
	const [folderStates, setFolderStates] = useState<Record<string, FolderState>>({});
	const [stagedChanges, setStagedChanges] = useState<ProjectFileChange[]>([]);
	const [managedFileContents, setManagedFileContents] = useState<Record<string, string>>({});
	const [originalManagedFileContents, setOriginalManagedFileContents] = useState<
		Record<string, string>
	>({});
	const [managedFileLoadErrors, setManagedFileLoadErrors] = useState<Record<string, string>>({});
	const [managedFileLoading, setManagedFileLoading] = useState<Set<string>>(new Set());
	const [projectLock, setProjectLock] = useState(() => projectLockFor(initialProject));
	const [hasLoaded, setHasLoaded] = useState(false);
	const [composeLoad, setComposeLoad] = useState<'pending' | 'loaded' | 'failed'>('pending');
	const [isLoading, setIsLoading] = useState(false);
	const [filesLoading, setFilesLoading] = useState(false);
	const [filesError, setFilesError] = useState<string>();
	const [filesTruncated, setFilesTruncated] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [validationError, setValidationError] = useState<ProjectValidationError>();
	const [editorJump, setEditorJump] = useState<{
		target: ProjectValidationError['target'];
		jump: CodeEditorJumpTarget;
	}>();
	const [pendingDrafts, setPendingDrafts] = useState<PendingFileDrafts>({ managed: {} });
	const [showDiscard, setShowDiscard] = useState(false);
	const [showReloadConfirmation, setShowReloadConfirmation] = useState(false);
	const [pendingDelete, setPendingDelete] = useState<ManagedProjectFileEntry>();
	const [previewSession] = useState(() => makeComposePreviewSession(storage.bool));
	const previewEnabled = previewSession.isEnabled;
	const [requestedDeployOptions, setRequestedDeployOptions] = useState<DeployOptions>();
	const draftsSuppressedRef = useRef(false);
	const jumpCounterRef = useRef(0);

	const acceptsEnvironmentContext = useClientManager((s) => s.acceptsEnvironmentContext(envID));
	const canUpdateProject = usePermission(Permission.Projects.update, envID);
	const canDeployProject = usePermission(Permission.Projects.deploy, envID);
	const sessionIsCurrent = () => isSessionCurrent(sessionIdentity, envID);
	const sessionCurrent = sessionIdentity === currentSession && acceptsEnvironmentContext;
	const readOnlyReason = projectLock === undefined ? undefined : lockReasons[projectLock];
	const [advanced] = useAdvancedFeatures();
	const composeLoaded = composeLoad === 'loaded';
	const editorReady = composeLoaded && !isLoading;
	const canWrite = editorReady && projectLock === undefined && sessionCurrent && canUpdateProject;
	const canEdit = canWrite && advanced;
	const canEditEnv =
		editorReady && projectLock !== 'archived' && sessionCurrent && canUpdateProject && advanced;

	const hasCoreChanges =
		restored !== undefined ||
		composeContent !== originalComposeContent ||
		envContent !== originalEnvContent;
	const changedManagedFilePaths = useMemo(
		() =>
			Object.keys(managedFileContents)
				.filter((path) => managedFileContents[path] !== originalManagedFileContents[path])
				.sort(),
		[managedFileContents, originalManagedFileContents]
	);
	const hasManagedChanges = stagedChanges.length > 0 || changedManagedFilePaths.length > 0;
	const hasChanges = hasCoreChanges || hasManagedChanges;

	const displayedFiles = useMemo(
		() => ProjectFileWorkspaceHelpers.apply(projectFiles, stagedChanges),
		[projectFiles, stagedChanges]
	);
	const displayedPathSet = useMemo(
		() => new Set(displayedFiles.map((entry) => entry.relativePath)),
		[displayedFiles]
	);
	const childrenIndex = useMemo(() => childrenByParent(displayedFiles), [displayedFiles]);
	const entriesByPath = useMemo(
		() => new Map(displayedFiles.map((entry) => [entry.relativePath, entry])),
		[displayedFiles]
	);

	const latest = useRef({
		composeContent,
		originalComposeContent,
		envContent,
		originalEnvContent,
		managedFileContents,
		originalManagedFileContents,
		displayedFiles,
		projectFiles,
		stagedChanges,
		folderStates,
		canEdit,
		canEditEnv,
		composeLoaded,
		pendingDrafts,
		validationError
	});
	useLayoutEffect(() => {
		latest.current = {
			composeContent,
			originalComposeContent,
			envContent,
			originalEnvContent,
			managedFileContents,
			originalManagedFileContents,
			displayedFiles,
			projectFiles,
			stagedChanges,
			folderStates,
			canEdit,
			canEditEnv,
			composeLoaded,
			pendingDrafts,
			validationError
		};
	});

	const persistCurrentDrafts = useEffectEvent(() => {
		if (!draftScope || !latest.current.composeLoaded || draftsSuppressedRef.current) return;
		if (!isSessionCurrent(sessionIdentity, envID)) return;
		const persist = (
			key: string,
			content: string,
			original: string,
			pending: SavedFileDraft | undefined
		) => {
			const action = draftPersistence({
				hasPending: pending !== undefined,
				hasChanges: content !== original
			});
			if (action === 'save') composeDraftStore.saveFileDraft(draftScope, key, content);
			else if (action === 'remove') composeDraftStore.removeFileDraft(draftScope, key);
		};
		const snap = latest.current;
		if (snap.canEdit) {
			persist(
				composeFileDraftKey,
				snap.composeContent,
				snap.originalComposeContent,
				snap.pendingDrafts.compose
			);
			for (const [path, content] of Object.entries(snap.managedFileContents)) {
				const original = snap.originalManagedFileContents[path];
				if (original === undefined) continue;
				persist(managedFileDraftKey(path), content, original, snap.pendingDrafts.managed[path]);
			}
		}
		if (snap.canEditEnv)
			persist(envFileDraftKey, snap.envContent, snap.originalEnvContent, snap.pendingDrafts.env);
	});

	useEffect(() => {
		if (!draftScope || !composeLoaded) return;
		const timer = setTimeout(() => {
			persistCurrentDrafts();
		}, draftPersistDelayMs);
		return () => clearTimeout(timer);
	}, [
		draftScope,
		composeLoaded,
		composeContent,
		originalComposeContent,
		envContent,
		originalEnvContent,
		managedFileContents,
		originalManagedFileContents
	]);

	useEffect(() => {
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'background' || state === 'inactive') persistCurrentDrafts();
		});
		return () => {
			subscription.remove();
			persistCurrentDrafts();
		};
	}, []);

	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const loadWorkspace = useCallback(async () => {
		const client = useClientManager.getState().client;
		const current = () => isSessionCurrent(sessionIdentity, envID);
		if (!current() || !client) return;
		setFilesLoading(true);
		setFilesError(undefined);
		const startedContents = latest.current.managedFileContents;
		const startedChanges = latest.current.stagedChanges;
		await withCleanup(
			async () => {
				try {
					const { workspace, isIncremental, assembled } = await fetchWorkspaceTree(
						client,
						envID,
						projectID,
						latest.current.folderStates
					);
					if (!current()) return;
					setProjectFiles(assembled.files);
					setFilesTruncated(assembled.truncated);
					setIncremental(isIncremental);
					setFolderStates(
						Object.fromEntries(assembled.loaded.map((path) => [path, 'loaded' as const]))
					);
					setFileTreeRevision(workspace.fileTreeRevision);
					setStagedChanges((changes) =>
						changes.filter((change) => !startedChanges.includes(change))
					);
					const kept = changedSince(latest.current.managedFileContents, startedContents);
					setManagedFileContents((contents) => changedSince(contents, startedContents));
					setOriginalManagedFileContents((originals) =>
						Object.fromEntries(Object.entries(originals).filter(([path]) => path in kept))
					);
					setManagedFileLoadErrors({});
				} catch (error) {
					if (current()) setFilesError(friendlyErrorMessage(error));
				}
			},
			() => setFilesLoading(false)
		);
	}, [envID, projectID, sessionIdentity]);

	const loadFolder = useCallback(
		async (displayedPath: string) => {
			const client = useClientManager.getState().client;
			const current = () => isSessionCurrent(sessionIdentity, envID);
			if (!current() || !client) return;
			const serverPath = workspaceServerPath(latest.current.stagedChanges, displayedPath);
			if (!serverPath) return;
			let files = latest.current.projectFiles;
			for (const path of workspaceFolderChain(serverPath)) {
				const state = latest.current.folderStates[path];
				if (state === 'loaded') continue;
				if (state !== undefined) return;
				if (!files.some((file) => file.isDirectory && file.relativePath === path)) return;
				setFolderStates((states) => ({ ...states, [path]: 'loading' }));
				const result = await fetchFolderListing(client, envID, projectID, path);
				if (!current()) return;
				if (!isListing(result)) {
					setFolderStates((states) => ({ ...states, [path]: 'failed' }));
					showToast(Toasts.error(friendlyErrorMessage(result.error)));
					return;
				}
				files = mergeWorkspaceFolder(files, path, result.files);
				setProjectFiles((existing) => mergeWorkspaceFolder(existing, path, result.files));
				if (result.truncated) setFilesTruncated(true);
				setFolderStates((states) => ({ ...states, [path]: 'loaded' }));
			}
		},
		[envID, projectID, sessionIdentity]
	);

	const loadFiles = useCallback(async () => {
		const client = useClientManager.getState().client;
		const current = () => isSessionCurrent(sessionIdentity, envID);
		if (!current() || !client) return;
		setIsLoading(true);
		setErrorMessage(undefined);
		const applyCompose = (compose: ProjectDetails) => {
			setHistoryProject(
				supportsHistory(compose)
					? {
							composeHistoryLimit: compose.composeHistoryLimit,
							composeHash: compose.composeHash,
							composeFileName: compose.composeFileName,
							overrideFileName: compose.overrideFileName || undefined,
							overrideContent: compose.overrideContent,
							gitOpsManagedBy: compose.gitOpsManagedBy,
							gitOpsSyncMode: compose.gitOpsSyncMode,
							isArchived: compose.isArchived
						}
					: undefined
			);
			setRestored(undefined);
			setProjectName(projectDisplayName(compose));
			setComposeRelatedPaths(
				new Set([
					...(compose.includeFiles ?? []).map((file) => file.relativePath),
					...overrideNames
				])
			);
			setComposeFileName(compose.composeFileName ? compose.composeFileName : 'compose.yml');
			const serverCompose = compose.composeContent ?? '';
			const serverEnv = compose.envContent ?? '';
			setComposeContent(serverCompose);
			setEnvContent(serverEnv);
			setOriginalComposeContent(serverCompose);
			setOriginalEnvContent(serverEnv);
			setProjectLock(projectLockFor(compose));
			setValidationError(undefined);
			draftsSuppressedRef.current = false;
			if (draftScope) {
				const saved = composeDraftStore.listProjectFileDrafts(draftScope);
				const composeSaved = saved[composeFileDraftKey];
				const envSaved = saved[envFileDraftKey];
				if (composeSaved?.content === serverCompose)
					composeDraftStore.removeFileDraft(draftScope, composeFileDraftKey);
				if (envSaved?.content === serverEnv)
					composeDraftStore.removeFileDraft(draftScope, envFileDraftKey);
				setPendingDrafts((pending) => ({
					managed: pending.managed,
					compose: composeSaved?.content === serverCompose ? undefined : composeSaved,
					env: envSaved?.content === serverEnv ? undefined : envSaved
				}));
			}
			setComposeLoad('loaded');
		};
		const composeTask = withCleanup(
			async () => {
				try {
					const compose = await client.projects.compose({ envID, projectID });
					if (!current()) return;
					applyCompose(compose);
				} catch (error) {
					if (!current()) return;
					setErrorMessage(friendlyErrorMessage(error));
					setComposeLoad((load) => (load === 'loaded' ? load : 'failed'));
				}
			},
			() => {
				setIsLoading(false);
				setHasLoaded(true);
			}
		);
		await Promise.all([composeTask, loadWorkspace()]);
	}, [envID, projectID, sessionIdentity, loadWorkspace, draftScope]);

	useEffect(() => {
		void loadFiles();
	}, [loadFiles]);

	const loadManagedFileContent = useCallback(
		async (path: string, force = false) => {
			if (!force && latest.current.managedFileContents[path] !== undefined) return;
			if (
				latest.current.displayedFiles.find((entry) => entry.relativePath === path)?.isDirectory ===
				true
			)
				return;
			const client = useClientManager.getState().client;
			const isCurrent = () => isSessionCurrent(sessionIdentity, envID);
			if (!isCurrent() || !client) return;
			const serverPath = workspaceServerPath(latest.current.stagedChanges, path);
			if (!serverPath) return;
			setManagedFileLoading((current) => new Set(current).add(path));
			setManagedFileLoadErrors((current) =>
				ProjectFileWorkspaceHelpers.removeRecord(current, path)
			);
			await withCleanup(
				async () => {
					const loaded = await loadWorkspaceFileText(client, envID, projectID, serverPath);
					if ('error' in loaded) {
						const message = friendlyErrorMessage(loaded.error);
						setManagedFileLoadErrors((current) => ({ ...current, [path]: message }));
						return;
					}
					if (!isCurrent()) return;
					const { content } = loaded;
					setManagedFileContents((current) => ({ ...current, [path]: content }));
					setOriginalManagedFileContents((current) => ({ ...current, [path]: content }));
					if (draftScope) {
						const saved = composeDraftStore.getFileDraft(draftScope, managedFileDraftKey(path));
						if (saved) {
							const entry = latest.current.displayedFiles.find(
								(item) => item.relativePath === path
							);
							const editable = !entry || !isProtectedEntry(entry);
							if (saved.content === content) {
								composeDraftStore.removeFileDraft(draftScope, managedFileDraftKey(path));
							} else if (editable) {
								setPendingDrafts((current) => ({
									...current,
									managed: { ...current.managed, [path]: saved }
								}));
							}
						}
					}
				},
				() =>
					setManagedFileLoading((current) => {
						const next = new Set(current);
						next.delete(path);
						return next;
					})
			);
		},
		[envID, projectID, sessionIdentity, draftScope]
	);

	const isDeleted = (path: string, changes: ProjectFileChange[]) =>
		changes.some(
			(change) =>
				change.operation === 'delete' &&
				ProjectFileWorkspaceHelpers.pathMatches(path, change.relativePath)
		);

	const buildProjectFileSaveChanges = (): ProjectFileChange[] => {
		const changes = stagedChanges.map((change) => ({ ...change }));
		const contentChanges: Record<string, string> = {};
		for (const path of changedManagedFilePaths) {
			const content = managedFileContents[path];
			if (content !== undefined) contentChanges[path] = content;
		}
		const createFilePaths = new Set<string>();
		for (const change of changes) {
			if (change.operation !== 'create_file') continue;
			createFilePaths.add(change.relativePath);
			const content = contentChanges[change.relativePath];
			if (content !== undefined) change.content = content;
			else if (change.content === undefined) change.content = '';
		}
		for (const [path, content] of Object.entries(contentChanges).sort(([a], [b]) =>
			a < b ? -1 : a > b ? 1 : 0
		)) {
			if (createFilePaths.has(path) || isDeleted(path, changes)) continue;
			changes.push({ operation: 'update_file', relativePath: path, content });
		}
		return changes;
	};

	const invalidate = () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		cachedClient()?.invalidate(envID, [
			client.rest.environmentPath(envID, 'projects') + '*',
			client.rest.environmentPath(envID, 'projects/*')
		]);
	};

	const environmentName = () =>
		useEnvironmentsStore.getState().displayName(envID) ??
		useClientManager.getState().activeEnvironmentName;

	const validateWorkspaceYAML = (
		fileChanges: readonly ProjectFileChange[]
	): ProjectValidationError | undefined => {
		if (restored !== undefined || composeContent !== originalComposeContent) {
			const issue = ProjectDraftReview.syntaxError(composeContent);
			if (issue) {
				return {
					message: issue.message,
					line: issue.location?.line,
					column: issue.location?.column,
					target: { kind: 'compose' }
				};
			}
		}
		for (const change of fileChanges) {
			const lower = change.relativePath.toLowerCase();
			if ((lower.endsWith('.yml') || lower.endsWith('.yaml')) && change.content !== undefined) {
				const issue = ProjectDraftReview.syntaxError(change.content);
				if (issue) {
					return {
						message: `${ProjectFileWorkspaceHelpers.basename(change.relativePath)}: ${issue.message}`,
						line: issue.location?.line,
						column: issue.location?.column,
						target: { kind: 'managedFile', path: change.relativePath }
					};
				}
			}
		}
		return undefined;
	};

	const updateComposeContent = useCallback((text: string) => {
		draftsSuppressedRef.current = false;
		setComposeContent(text);
		setPendingDrafts((current) => (current.compose ? { ...current, compose: undefined } : current));
		if (latest.current.validationError?.target.kind === 'compose') {
			setValidationError(undefined);
			setErrorMessage(undefined);
		}
	}, []);

	const updateEnvContent = useCallback((text: string) => {
		draftsSuppressedRef.current = false;
		setEnvContent(text);
		setPendingDrafts((current) => (current.env ? { ...current, env: undefined } : current));
	}, []);

	const updateManagedFileContent = useCallback((path: string, text: string) => {
		draftsSuppressedRef.current = false;
		setManagedFileContents((current) => ({ ...current, [path]: text }));
		setPendingDrafts((current) =>
			current.managed[path]
				? { ...current, managed: ProjectFileWorkspaceHelpers.removeRecord(current.managed, path) }
				: current
		);
		const currentValidation = latest.current.validationError;
		if (
			currentValidation?.target.kind === 'managedFile' &&
			currentValidation.target.path === path
		) {
			setValidationError(undefined);
			setErrorMessage(undefined);
		}
	}, []);

	const clearAllDrafts = () => {
		draftsSuppressedRef.current = true;
		if (draftScope) composeDraftStore.clearProjectDrafts(draftScope);
		setPendingDrafts({ managed: {} });
	};

	const restoreComposeDraft = () => {
		const saved = pendingDrafts.compose;
		if (!saved) return;
		draftsSuppressedRef.current = false;
		setComposeContent(saved.content);
		setPendingDrafts((current) => ({ ...current, compose: undefined }));
		setValidationError(undefined);
		setErrorMessage(undefined);
		showToast(Toasts.info('Draft restored'));
	};

	const discardComposeDraft = () => {
		if (draftScope) composeDraftStore.removeFileDraft(draftScope, composeFileDraftKey);
		setPendingDrafts((current) => ({ ...current, compose: undefined }));
	};

	const restoreEnvDraft = () => {
		const saved = pendingDrafts.env;
		if (!saved) return;
		draftsSuppressedRef.current = false;
		setEnvContent(saved.content);
		setPendingDrafts((current) => ({ ...current, env: undefined }));
		showToast(Toasts.info('Draft restored'));
	};

	const discardEnvDraft = () => {
		if (draftScope) composeDraftStore.removeFileDraft(draftScope, envFileDraftKey);
		setPendingDrafts((current) => ({ ...current, env: undefined }));
	};

	const restoreManagedFileDraft = (path: string) => {
		const saved = pendingDrafts.managed[path];
		if (!saved) return;
		draftsSuppressedRef.current = false;
		setManagedFileContents((current) => ({ ...current, [path]: saved.content }));
		setPendingDrafts((current) => ({
			...current,
			managed: ProjectFileWorkspaceHelpers.removeRecord(current.managed, path)
		}));
		setValidationError((current) =>
			current?.target.kind === 'managedFile' && current.target.path === path ? undefined : current
		);
		showToast(Toasts.info('Draft restored'));
	};

	const discardManagedFileDraft = (path: string) => {
		if (draftScope) composeDraftStore.removeFileDraft(draftScope, managedFileDraftKey(path));
		setPendingDrafts((current) => ({
			...current,
			managed: ProjectFileWorkspaceHelpers.removeRecord(current.managed, path)
		}));
	};

	const pendingCompose = canEdit ? pendingDrafts.compose : undefined;
	const pendingEnv = canEditEnv ? pendingDrafts.env : undefined;

	const restoreAllPendingDrafts = () => {
		let restoredAny = false;
		draftsSuppressedRef.current = false;
		if (pendingCompose) {
			setComposeContent(pendingCompose.content);
			restoredAny = true;
		}
		if (pendingEnv) {
			setEnvContent(pendingEnv.content);
			restoredAny = true;
		}
		setPendingDrafts((current) => ({
			...current,
			compose: pendingCompose ? undefined : current.compose,
			env: pendingEnv ? undefined : current.env
		}));
		if (restoredAny) {
			setValidationError(undefined);
			setErrorMessage(undefined);
			showToast(Toasts.info('Draft restored'));
		}
	};

	const discardAllPendingDrafts = () => {
		if (draftScope) {
			if (pendingCompose) composeDraftStore.removeFileDraft(draftScope, composeFileDraftKey);
			if (pendingEnv) composeDraftStore.removeFileDraft(draftScope, envFileDraftKey);
		}
		setPendingDrafts((current) => ({
			...current,
			compose: pendingCompose ? undefined : current.compose,
			env: pendingEnv ? undefined : current.env
		}));
	};

	const goToValidationError = (onNavigate?: (destination: ProjectFilesDestination) => void) => {
		if (!validationError) return;
		setSelected(validationError.target);
		onNavigate?.(validationError.target);
		if (validationError.line !== undefined) {
			jumpCounterRef.current += 1;
			setEditorJump({
				target: validationError.target,
				jump: {
					line: validationError.line,
					column: validationError.column,
					token: jumpCounterRef.current
				}
			});
		}
	};

	const saveChanges = async (deploy = false, deployOptions?: DeployOptions) => {
		const client = useClientManager.getState().client;
		if (
			!canEditEnv ||
			!hasChanges ||
			!client ||
			!sessionIsCurrent() ||
			!hasPermission(Permission.Projects.update, envID)
		)
			return;
		if (
			restored &&
			(!canEdit || !v3 || !historyProject || !hasPermission(Permission.Projects.read, envID))
		)
			return;
		const fileChanges = buildProjectFileSaveChanges();
		const syntaxIssue = validateWorkspaceYAML(fileChanges);
		if (syntaxIssue) {
			setValidationError(syntaxIssue);
			setErrorMessage(syntaxIssue.message);
			showToast(
				Toasts.error(
					syntaxIssue.line !== undefined
						? `Invalid YAML at line ${syntaxIssue.line}`
						: 'Invalid YAML'
				)
			);
			return;
		}
		setIsSaving(true);
		setErrorMessage(undefined);
		setValidationError(undefined);
		const progress = { savedCoreFiles: false };
		const performSave = async () => {
			const latestCompose = await client.projects.compose({ envID, projectID });
			if (!sessionIsCurrent()) return;
			if (
				restored &&
				(!canStageRevision(latestCompose, restored) ||
					latestCompose.composeHash !== historyProject?.composeHash ||
					fileChanges.length > 0)
			) {
				setErrorMessage(
					'Cannot restore after other project files changed. Copy your draft and reload.'
				);
				return;
			}
			const latestLock = projectLockFor(latestCompose);
			setProjectLock(latestLock);
			if (
				latestLock === 'archived' ||
				(latestLock === 'gitOps' &&
					(composeContent !== originalComposeContent || fileChanges.length > 0))
			) {
				setErrorMessage(lockReasons[latestLock]);
				return;
			}
			if (
				(latestLock !== 'gitOps' &&
					(latestCompose.composeContent ?? '') !== originalComposeContent) ||
				(latestCompose.envContent ?? '') !== originalEnvContent
			) {
				setErrorMessage(
					'Project files changed on the server. Copy your draft before reloading and applying your changes.'
				);
				showToast(Toasts.error('Server files changed. Your draft is preserved.'));
				return;
			}
			if (hasCoreChanges) {
				await client.projects.update({
					envID,
					projectID,
					request: {
						expectedComposeHash:
							v3 && composeContent !== originalComposeContent
								? historyProject?.composeHash
								: undefined,
						...(restored && historyProject ? restoreFields(historyProject, restored) : {}),
						composeContent:
							restored || composeContent !== originalComposeContent ? composeContent : undefined,
						envContent: envContent !== originalEnvContent ? envContent : undefined
					}
				});
				setRestored(undefined);
				setHistoryProject(undefined);
				setOriginalComposeContent(composeContent);
				setOriginalEnvContent(envContent);
				if (draftScope) {
					composeDraftStore.removeFileDraft(draftScope, composeFileDraftKey);
					composeDraftStore.removeFileDraft(draftScope, envFileDraftKey);
				}
				progress.savedCoreFiles = true;
			}
			if (!sessionIsCurrent()) return;
			if (fileChanges.length > 0) {
				await client.projects.updateWorkspace({
					envID,
					projectID,
					fileTreeRevision,
					changes: fileChanges
				});
			}
			if (!sessionIsCurrent()) return;
			clearAllDrafts();
			showToast(Toasts.success('Saved'));
			if (deploy && hasPermission(Permission.Projects.deploy, envID)) {
				const started = useProjectDeploymentStore.getState().start({
					kind: 'up',
					envID,
					targetID: projectID,
					targetName: projectName,
					environmentName: environmentName(),
					deployOptions,
					presentSheet: nav.openDeployment
				});
				if (!started)
					showToast(Toasts.info('Files saved. Use Deploy Saved Project to try deployment again.'));
			}
			invalidate();
			useResourceMutationStore.getState().markChanged('projects', envID);
			await loadFiles();
		};
		const reportFailure = (error: unknown) => {
			setErrorMessage(friendlyErrorMessage(error));
			if (error instanceof ComposeDocumentError) {
				setValidationError({
					message: error.message,
					line: error.location?.line,
					column: error.location?.column,
					target: { kind: 'compose' }
				});
			}
			showToast(
				Toasts.error(
					progress.savedCoreFiles
						? 'Compose and environment saved; additional files could not be saved.'
						: "Couldn't save"
				)
			);
			if (progress.savedCoreFiles && sessionIsCurrent()) {
				invalidate();
				useResourceMutationStore.getState().markChanged('projects', envID);
			}
		};
		await withCleanup(
			async () => {
				try {
					await performSave();
				} catch (error) {
					reportFailure(error);
				}
			},
			() => setIsSaving(false)
		);
	};

	const remapManagedState = (oldPath: string, newPath: string) => {
		setManagedFileContents((current) =>
			ProjectFileWorkspaceHelpers.remapRecord(current, oldPath, newPath)
		);
		setOriginalManagedFileContents((current) =>
			ProjectFileWorkspaceHelpers.remapRecord(current, oldPath, newPath)
		);
		setManagedFileLoadErrors((current) =>
			ProjectFileWorkspaceHelpers.remapRecord(current, oldPath, newPath)
		);
		setManagedFileLoading(
			(current) =>
				new Set(
					[...current].map((path) =>
						ProjectFileWorkspaceHelpers.pathMatches(path, oldPath)
							? `${newPath}${path.slice(oldPath.length)}`
							: path
					)
				)
		);
	};

	const removeManagedState = (root: string) => {
		setManagedFileContents((current) => ProjectFileWorkspaceHelpers.removeRecord(current, root));
		setOriginalManagedFileContents((current) =>
			ProjectFileWorkspaceHelpers.removeRecord(current, root)
		);
		setManagedFileLoadErrors((current) => ProjectFileWorkspaceHelpers.removeRecord(current, root));
		setManagedFileLoading(
			(current) =>
				new Set([...current].filter((path) => !ProjectFileWorkspaceHelpers.pathMatches(path, root)))
		);
		setPendingDrafts((current) => ({
			...current,
			managed: ProjectFileWorkspaceHelpers.removeRecord(current.managed, root)
		}));
		if (draftScope) composeDraftStore.removeFileDraft(draftScope, managedFileDraftKey(root));
	};

	const submitFileDialog = (result: ProjectFileDialogResult): string | undefined => {
		switch (result.kind) {
			case 'createFile': {
				const path = ProjectFileWorkspaceHelpers.planCreate(
					displayedPathSet,
					result.parentPath,
					result.name,
					composeFileName
				);
				if (path === undefined) return 'Use a unique file name that is not reserved by Arcane.';
				setStagedChanges((current) => [
					...current,
					{ operation: 'create_file', relativePath: path, content: '' }
				]);
				setManagedFileContents((current) => ({ ...current, [path]: '' }));
				setSelected({ kind: 'managedFile', path });
				return undefined;
			}
			case 'createFolder': {
				const path = ProjectFileWorkspaceHelpers.planCreate(
					displayedPathSet,
					result.parentPath,
					result.name,
					composeFileName
				);
				if (path === undefined) return 'Use a unique folder name that is not reserved by Arcane.';
				setStagedChanges((current) => [
					...current,
					{ operation: 'create_folder', relativePath: path }
				]);
				return undefined;
			}
			case 'rename': {
				const plan = ProjectFileWorkspaceHelpers.planRename(
					displayedPathSet,
					result.path,
					result.newName,
					composeFileName
				);
				if (plan === undefined) return 'Use a unique file name that is not reserved by Arcane.';
				setStagedChanges((current) => [
					...current,
					{ operation: 'rename', relativePath: result.path, newName: plan.newName }
				]);
				remapManagedState(result.path, plan.newPath);
				if (sameDestination(selected, { kind: 'managedFile', path: result.path }))
					setSelected({ kind: 'managedFile', path: plan.newPath });
				return undefined;
			}
			case 'move': {
				const entry = displayedFiles.find((e) => e.relativePath === result.path);
				const newPath = entry
					? ProjectFileWorkspaceHelpers.planMove(
							entry,
							displayedPathSet,
							result.path,
							result.newParentPath
						)
					: undefined;
				if (newPath === undefined) return 'Choose a different destination folder.';
				setStagedChanges((current) => [
					...current,
					{ operation: 'move', relativePath: result.path, newParentPath: result.newParentPath }
				]);
				remapManagedState(result.path, newPath);
				if (sameDestination(selected, { kind: 'managedFile', path: result.path }))
					setSelected({ kind: 'managedFile', path: newPath });
				return undefined;
			}
		}
	};

	const stageDelete = (entry: ManagedProjectFileEntry) => {
		setStagedChanges((current) => [
			...current,
			{
				operation: 'delete',
				relativePath: entry.relativePath,
				recursive: entry.isDirectory ? true : undefined
			}
		]);
		removeManagedState(entry.relativePath);
		if (
			selected.kind === 'managedFile' &&
			ProjectFileWorkspaceHelpers.pathMatches(selected.path, entry.relativePath)
		) {
			setSelected({ kind: 'files' });
		}
	};

	const openFileDialog = (dialog: ProjectFileDialog) => {
		if (fileTreeRevision === undefined || filesLoading) {
			showToast(Toasts.error("Project files haven't loaded yet."));
			return;
		}
		nav.openFileDialog({
			dialog,
			folders: displayedFiles.filter((entry) => entry.isDirectory),
			existingPaths: displayedPathSet,
			composeFileName,
			onSubmit: submitFileDialog
		});
	};

	useDeleteConfirmation(
		showDiscard,
		setShowDiscard,
		{
			title: 'Discard unsaved changes?',
			actions: [
				{
					title: 'Discard',
					action: () => {
						clearAllDrafts();
						dismiss();
					}
				}
			],
			dismissOnConfirm: false
		},
		projectFilesConfirmationHost
	);
	useDeleteConfirmation(
		showReloadConfirmation,
		setShowReloadConfirmation,
		{
			title: 'Reload and discard unsaved changes?',
			actions: [
				{
					title: 'Reload',
					action: () => {
						clearAllDrafts();
						void loadFiles();
					}
				}
			],
			dismissOnConfirm: false
		},
		projectFilesConfirmationHost
	);
	useItemDeleteConfirmation(
		pendingDelete,
		setPendingDelete,
		(entry) => ({
			title: entry.isDirectory ? 'Delete Folder' : 'Delete File',
			message: entry.isDirectory
				? `Delete ${entry.relativePath} and all files inside it.`
				: `Delete ${entry.relativePath}.`,
			icon: 'trash',
			actions: [{ title: 'Delete', action: () => stageDelete(entry) }],
			dismissOnConfirm: false
		}),
		projectFilesConfirmationHost
	);

	const childEntries = (folderPath: string): readonly ManagedProjectFileEntry[] =>
		childrenIndex.get(folderPath) ?? [];

	const folderServerState = (folderPath: string): FolderState | 'local' | undefined => {
		if (!incremental) return 'loaded';
		const serverPath = workspaceServerPath(stagedChanges, folderPath);
		if (serverPath === null) return 'local';
		if (serverPath === '') return hasLoaded ? 'loaded' : undefined;
		return folderStates[serverPath];
	};
	const folderReady = (folderPath: string) => {
		const state = folderServerState(folderPath);
		return state === 'loaded' || state === 'local';
	};
	const folderLoading = (folderPath: string) =>
		filesLoading || folderServerState(folderPath) === 'loading';
	const folderNeedsLoad = (folderPath: string) =>
		incremental && !filesLoading && folderServerState(folderPath) === undefined;

	const selectedFolder = destinationFolderPath(selected);
	const selectedFolderNeedsLoad = selectedFolder !== '' && folderNeedsLoad(selectedFolder);
	useEffect(() => {
		if (selectedFolderNeedsLoad) void loadFolder(selectedFolder);
	}, [selectedFolderNeedsLoad, selectedFolder, loadFolder]);

	const fileHasUnsavedContent = (path: string) =>
		managedFileContents[path] !== undefined &&
		managedFileContents[path] !== originalManagedFileContents[path];

	const browserRowDetail = (entry: ManagedProjectFileEntry): string | undefined => {
		if (entry.isDirectory) {
			if (!folderReady(entry.relativePath)) return undefined;
			const count = childEntries(entry.relativePath).length;
			return count === 1 ? '1 item' : `${count} items`;
		}
		if (entry.pending && originalManagedFileContents[entry.relativePath] === undefined)
			return 'New file';
		return formatFileBytes(entry.size);
	};

	const entryFor = (path: string) => entriesByPath.get(path);

	const openHistory =
		v3 && canRead && sessionCurrent && historyProject && !isLoading && !isSaving
			? () =>
					nav.openRevisions({
						envID,
						projectID,
						sessionIdentity,
						project: historyProject,
						dirty: !!restored || composeContent !== originalComposeContent,
						draft: {
							composeFileName,
							composeContent,
							overrideFileName: restored
								? restored.overrideFileName
								: historyProject.overrideFileName,
							overrideContent: restored
								? restored.overrideContent
								: historyProject.overrideFileName
									? (historyProject.overrideContent ?? '')
									: undefined
						},
						stage:
							canEdit && !hasManagedChanges
								? (detail) => {
										if (
											!sessionIsCurrent() ||
											!hasPermission(Permission.Projects.update, envID) ||
											!canStageRevision(historyProject, detail)
										)
											return;
										setComposeContent(detail.composeContent);
										setRestored(detail);
										setErrorMessage(undefined);
									}
								: undefined
					})
			: undefined;
	const restoreNotice = restored
		? `Unsaved revision ${restored.id.slice(0, 8)}${restored.overrideFileName ? ` · Restore ${restored.overrideFileName}` : historyProject?.overrideFileName ? ` · Remove ${historyProject.overrideFileName}` : ''}`
		: undefined;
	const openDraftReview = () => {
		const fileChanges = buildProjectFileSaveChanges();
		const syntaxIssue = validateWorkspaceYAML(fileChanges);
		if (syntaxIssue) {
			setValidationError(syntaxIssue);
			setErrorMessage(syntaxIssue.message);
			showToast(
				Toasts.error(
					syntaxIssue.line !== undefined
						? `Invalid YAML at line ${syntaxIssue.line}`
						: 'Invalid YAML'
				)
			);
			return;
		}
		setValidationError(undefined);
		setErrorMessage(undefined);
		nav.openDraftReview({
			originalCompose: originalComposeContent,
			compose: composeContent,
			environmentChanged: envContent !== originalEnvContent,
			additionalChanges: [
				...(restoreNotice ? [restoreNotice] : []),
				...changedManagedFilePaths,
				...stagedChanges.map((change) => change.relativePath)
			],
			canDeploy: hasPermission(Permission.Projects.deploy, envID),
			onDismiss: (deploy) => {
				if (deploy && useClientManager.getState().supportsPost26MobileFeatures) {
					nav.openDeployOptions(envID, {
						deploy: (options) => {
							setRequestedDeployOptions(options);
							void saveChanges(true, options);
						}
					});
				} else {
					void saveChanges(deploy, requestedDeployOptions);
				}
			}
		});
	};
	return {
		openHistory,
		restoreNotice,
		environmentID: envID,
		projectID,
		selected,
		hasLoaded,
		isLoading,
		isSaving,
		errorMessage,
		retryLoad: composeLoad === 'failed' && !isLoading ? () => void loadFiles() : undefined,
		validationError,
		editorJump,
		goToValidationError,
		hasPendingComposeDraft: pendingCompose !== undefined,
		hasPendingEnvDraft: pendingEnv !== undefined,
		hasPendingCoreDrafts: pendingCompose !== undefined || pendingEnv !== undefined,
		pendingCoreDraftSummary:
			pendingCompose && pendingEnv
				? `${composeFileName} and .env`
				: pendingCompose
					? composeFileName
					: pendingEnv
						? '.env'
						: undefined,
		hasPendingManagedDraft: (path: string) => canEdit && pendingDrafts.managed[path] !== undefined,
		restoreComposeDraft,
		discardComposeDraft,
		restoreEnvDraft,
		discardEnvDraft,
		restoreManagedFileDraft,
		discardManagedFileDraft,
		restoreAllPendingDrafts,
		discardAllPendingDrafts,
		filesLoading,
		filesError,
		filesTruncated,
		retryFiles: () => (hasManagedChanges ? setShowReloadConfirmation(true) : void loadWorkspace()),
		readOnlyReason,
		envReadOnlyReason: projectLock === 'archived' ? lockReasons.archived : undefined,
		advanced,
		canWrite,
		canEdit,
		canEditEnv,
		sessionIsCurrent: sessionCurrent,
		hasChanges,
		projectName,
		composeFileName,
		composeContent,
		setComposeContent: updateComposeContent,
		envContent,
		setEnvContent: updateEnvContent,
		composeChanged: !!restored || composeContent !== originalComposeContent,
		envChanged: envContent !== originalEnvContent,
		composeRelatedPaths,
		displayedFiles,
		childEntries,
		folderLoading,
		folderReady,
		folderNeedsLoad,
		loadFolder,
		browserRowDetail,
		fileHasUnsavedContent,
		entryFor,
		managedFileContent: (path: string) => managedFileContents[path],
		setManagedFileContent: updateManagedFileContent,
		managedFileIsLoading: (path: string) => managedFileLoading.has(path),
		managedFileNeedsLoad: (path: string) =>
			managedFileContents[path] === undefined &&
			managedFileLoadErrors[path] === undefined &&
			!managedFileLoading.has(path),
		managedFileLoadError: (path: string) => managedFileLoadErrors[path],
		loadManagedFileContent,
		isEntryReadOnly: (path: string) => {
			const entry = entryFor(path);
			return (
				!canEdit ||
				filesLoading ||
				managedFileContents[path] === undefined ||
				(entry !== undefined && isProtectedEntry(entry))
			);
		},
		emptyStateMessage: canEdit
			? 'Add files or folders here with the + button.'
			: 'This folder is empty.',
		done: () => (hasChanges ? setShowDiscard(true) : dismiss()),
		reload: () => (hasChanges ? setShowReloadConfirmation(true) : void loadFiles()),
		refresh: async () => {
			if (hasChanges) setShowReloadConfirmation(true);
			else await loadFiles();
		},
		previewEnabled,
		canDeploy: canDeployProject,
		save: () => {
			if (!previewEnabled) {
				void saveChanges();
				return;
			}
			openDraftReview();
		},
		reviewAndDeploy: openDraftReview,
		deploySaved: () => {
			if (!sessionIsCurrent()) return;
			useProjectDeploymentStore.getState().start({
				kind: 'up',
				envID,
				targetID: projectID,
				targetName: projectName,
				environmentName: environmentName(),
				deployOptions: requestedDeployOptions,
				presentSheet: nav.openDeployment
			});
		},
		newFile: (parentPath: string) => openFileDialog({ kind: 'createFile', parentPath }),
		newFolder: (parentPath: string) => openFileDialog({ kind: 'createFolder', parentPath }),
		rename: (entry: ManagedProjectFileEntry) =>
			openFileDialog({ kind: 'rename', path: entry.relativePath, currentName: entry.name }),
		move: (entry: ManagedProjectFileEntry) =>
			openFileDialog({ kind: 'move', path: entry.relativePath }),
		requestDelete: (entry: ManagedProjectFileEntry) => {
			if (filesLoading) showToast(Toasts.error("Project files haven't loaded yet."));
			else setPendingDelete(entry);
		},
		resolveVariables: () =>
			nav.openRenderCompose(envID, {
				initialCompose: composeContent,
				initialEnv: envContent,
				onApply: updateComposeContent
			})
	};
}

export type ProjectFilesWorkspaceModel = ReturnType<typeof useProjectFilesWorkspace>;

export function useProjectWorkspaceFolder(model: ProjectFilesWorkspaceModel, folderPath: string) {
	const needsLoad = model.folderNeedsLoad(folderPath);
	const { loadFolder } = model;
	useEffect(() => {
		if (needsLoad) void loadFolder(folderPath);
	}, [needsLoad, loadFolder, folderPath]);
}

export function destinationTitle(
	model: ProjectFilesWorkspaceModel,
	destination: ProjectFilesDestination
): string {
	switch (destination.kind) {
		case 'compose':
			return model.composeFileName;
		case 'env':
			return '.env';
		case 'files':
			return 'Project Files';
		case 'folder':
		case 'managedFile':
			return ProjectFileWorkspaceHelpers.basename(destination.path);
	}
}

export function destinationFolderPath(destination: ProjectFilesDestination): string {
	switch (destination.kind) {
		case 'folder':
			return destination.path;
		case 'managedFile':
			return ProjectFileWorkspaceHelpers.parentPath(destination.path);
		case 'compose':
		case 'env':
		case 'files':
			return '';
	}
}
