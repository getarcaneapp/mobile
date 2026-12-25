import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useAdvancedFeatures } from '@/core/advanced-features';
import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { routePayloads } from '@/features/projects/project-routes';
import type {
	ComposeSnapshot,
	ProjectRevision,
	ProjectRevisionDetail
} from '@/sdk/models/project/ProjectRevision';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import {
	canStageRevision,
	revisionDiff,
	revisionTitle,
	revisionByline,
	supportsHistory,
	type HistoryProject,
	type RevisionLine
} from './model/project-revisions';

export type ProjectRevisionsPayload = {
	envID: string;
	projectID: string;
	sessionIdentity: string;
	project: HistoryProject;
	draft: ComposeSnapshot;
	dirty: boolean;
	stage?: (detail: ProjectRevisionDetail) => void;
};
type HistoryRow =
	| { key: string; type: 'revision'; title: string; subtitle: string; revision: ProjectRevision }
	| { key: string; type: 'line'; line: RevisionLine };

export function useProjectRevisions() {
	const router = useRouter();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const [payload] = useState(() => routePayloads.get<ProjectRevisionsPayload>(token));
	useEffect(
		() => () => {
			routePayloads.delete(token);
		},
		[token]
	);
	const [advanced] = useAdvancedFeatures();
	const canRead = usePermission(Permission.Projects.read, payload?.envID);
	const canUpdate = usePermission(Permission.Projects.update, payload?.envID);
	const client = useClientManager((s) =>
		payload &&
		s.apiGeneration === 'v3' &&
		s.cacheSessionIdentity === payload.sessionIdentity &&
		s.acceptsEnvironmentContext(payload.envID)
			? s.client
			: undefined
	);
	const available = !!client && !!payload && canRead && supportsHistory(payload.project);
	const [versions, setVersions] = useState<ProjectRevision[]>([]);
	const [selected, setSelected] = useState<ProjectRevisionDetail>();
	const [base, setBase] = useState<ProjectRevisionDetail>();
	const [choosing, setChoosing] = useState(false);
	const [confirm, setConfirm] = useState(false);
	const [request, setRequest] = useState<{ id?: string; asBase?: boolean }>({});
	const [outcome, setOutcome] = useState<{
		client: typeof client;
		request: typeof request;
		error?: string;
	}>();
	const settled = outcome?.client === client && outcome?.request === request ? outcome : undefined;
	const loading = !settled;
	const error = settled?.error;
	const clearError = () => setOutcome({ client, request });
	useEffect(() => {
		if (!client || !payload || !available) return;
		const controller = new AbortController();
		const projects = client.withSignal(controller.signal).projects;
		const args = { envID: payload.envID, projectID: payload.projectID };
		const load = async () => {
			if (request.id) {
				const detail = await projects.revision({ ...args, revisionID: request.id });
				if (controller.signal.aborted) return;
				if (detail.id !== request.id) throw new Error('Unexpected revision.');
				if (request.asBase) {
					setBase(detail);
					setChoosing(false);
				} else setSelected(detail);
			} else {
				const page = await projects.revisions(args);
				if (!controller.signal.aborted) setVersions(page.data);
			}
		};
		void load().then(
			() => {
				if (!controller.signal.aborted) setOutcome({ client, request });
			},
			(reason: unknown) => {
				if (!controller.signal.aborted)
					setOutcome({ client, request, error: friendlyErrorMessage(reason) });
			}
		);
		return () => controller.abort();
	}, [available, client, payload, request]);
	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};
	const back = () => {
		if (loading || !available) dismiss();
		else if (confirm) setConfirm(false);
		else if (choosing) {
			setChoosing(false);
			clearError();
		} else if (selected) {
			setSelected(undefined);
			setBase(undefined);
			clearError();
		} else if (error && versions.length) clearError();
		else dismiss();
	};
	const detail = available && !choosing ? selected : undefined;
	const compare = base ?? payload?.draft;
	const lines = detail && compare ? revisionDiff(compare, detail) : [];
	const rows: HistoryRow[] = detail
		? lines.map((line, index) => ({ key: `${detail.id}:${index}`, type: 'line', line }))
		: available
			? versions
					.filter((version) => version.id !== selected?.id)
					.map((revision) => ({
						key: revision.id,
						type: 'revision',
						revision,
						title: revisionTitle(revision),
						subtitle: revisionByline(revision)
					}))
			: [];
	const canRestore = !!(
		detail &&
		payload?.stage &&
		advanced &&
		canUpdate &&
		canStageRevision(payload.project, detail)
	);
	const actions: { title: string; onPress: () => void }[] = [];
	let message = 'History unavailable for this connection.';
	if (available) {
		const limit = payload.project.composeHistoryLimit;
		if (error) message = error;
		else if (loading) message = 'Loading…';
		else if (detail)
			message = [
				revisionTitle(detail),
				revisionByline(detail),
				[detail.composeFileName, detail.overrideFileName].filter(Boolean).join(' + '),
				`${base ? `${revisionTitle(base)} · ${base.id.slice(0, 8)}` : 'Editor'} → selected version`,
				!lines.length ? 'No differences' : undefined,
				!canRestore ? 'Read-only revision.' : undefined
			]
				.filter(Boolean)
				.join('\n');
		else if (choosing) message = 'Compare the selected version against:';
		else
			message = `${limit ? `Keeps up to ${limit} ${limit === 1 ? 'version' : 'versions'}.` : 'History paused.'}${versions.length ? '' : ' No saved versions.'}`;
	}
	if (available && !loading) {
		if (error) actions.push({ title: 'Retry', onPress: () => setRequest({ ...request }) });
		else if (choosing)
			actions.push({
				title: 'Editor',
				onPress: () => {
					setBase(undefined);
					setChoosing(false);
				}
			});
		else if (detail) {
			if (!confirm && versions.length > 1)
				actions.push({ title: 'Compare Against…', onPress: () => setChoosing(true) });
			if (canRestore && !base && lines.length)
				actions.push({
					title: confirm ? 'Replace Editor Draft' : 'Restore to Editor…',
					onPress: () => {
						if (!confirm) {
							setConfirm(true);
							return;
						}
						payload?.stage?.(detail);
						dismiss();
					}
				});
		}
	}
	const warning =
		confirm && detail
			? `${payload?.dirty ? 'Unsaved Compose changes will be replaced. ' : ''}${detail.overrideFileName ? `Restores ${detail.overrideFileName}. ` : payload?.project.overrideFileName ? `Removes ${payload.project.overrideFileName} on save. ` : ''}Nothing is saved or deployed until you choose to do so.`
			: undefined;
	return {
		title: choosing ? 'Compare Against' : detail ? 'Compare Versions' : 'Compose History',
		back,
		backLabel: available && (selected || (error && versions.length)) && !loading ? 'Back' : 'Done',
		message,
		warning,
		actions,
		rows: loading || error ? [] : rows,
		select: (revision: ProjectRevision) => setRequest({ id: revision.id, asBase: choosing })
	};
}
