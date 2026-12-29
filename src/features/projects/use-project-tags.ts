import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ProjectTag } from '@/sdk/models/project/ProjectTag';
import { useClientManager } from '@/stores/client-manager';

import { localizedStandardCompare } from '@/features/containers/container-model';
import { useFormError } from '@/ui/components/form-error-state';

import {
	projectTagIsComposeManaged,
	tagOptionAsTag,
	type ProjectTagOption,
	type UpdateProjectTagRequest,
	type UpdateProjectTagResponse
} from './project-model';
import { routePayloads, type ProjectTagsPayload } from './project-routes';

export function useProjectTags() {
	const router = useRouter();
	const {
		envID = '0',
		projectID = '',
		token
	} = useLocalSearchParams<{ envID?: string; projectID?: string; token?: string }>();
	const [payload] = useState(() => routePayloads.get<ProjectTagsPayload>(token));
	useEffect(() => () => routePayloads.delete(token), [token]);

	const [tags, setTags] = useState<ProjectTag[]>(() => payload?.tags ?? []);
	const [catalog, setCatalog] = useState<ProjectTagOption[]>([]);
	const [newName, setNewName] = useState('');
	const [newColor, setNewColor] = useState<ProjectTag['color']>('blue');
	const [pendingName, setPendingName] = useState<string>();
	const [formError, setFormError] = useFormError();

	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!client) return;
		let cancelled = false;
		client.rest
			.get<ProjectTagOption[]>(client.rest.environmentPath(envID, 'projects/tags'))
			.then((options) => {
				if (!cancelled) setCatalog(options ?? []);
			})
			.catch(() => {
				if (!cancelled) setCatalog([]);
			});
		return () => {
			cancelled = true;
		};
	}, [envID]);

	const rows = useMemo(() => {
		const attachedNames = new Set(tags.map((t) => t.name));
		const unattached = catalog
			.filter((option) => !attachedNames.has(option.name))
			.map(tagOptionAsTag);
		const byName = (a: ProjectTag, b: ProjectTag) => localizedStandardCompare(a.name, b.name);
		return [...[...tags].sort(byName), ...unattached.sort(byName)];
	}, [tags, catalog]);

	const trimmedNewName = newName.trim();

	const setTag = async (
		name: string,
		attached: boolean,
		color: ProjectTag['color'] | undefined
	) => {
		const client = useClientManager.getState().client;
		if (!client || name === '') return;
		setPendingName(name);
		setFormError(undefined);
		const applyTag = async () => {
			const body: UpdateProjectTagRequest = { name, attached, color };
			const response = await client.rest.patch<UpdateProjectTagResponse>(
				client.rest.environmentPath(envID, `projects/${encodeURIComponent(projectID)}/tags`),
				{ body }
			);
			const next = response.tags ?? [];
			setTags(next);
			if (attached && name === trimmedNewName) setNewName('');
			if (attached && color !== undefined && !catalog.some((option) => option.name === name)) {
				setCatalog((current) => [...current, { name, color }]);
			}
			payload?.onChange(next);
		};
		await withCleanup(
			async () => {
				try {
					await applyTag();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setPendingName(undefined)
		);
	};

	return {
		rows,
		isAttached: (tag: ProjectTag) => tags.some((t) => t.name === tag.name),
		hasComposeManaged: tags.some(projectTagIsComposeManaged),
		newName,
		setNewName,
		newColor,
		setNewColor,
		trimmedNewName,
		pendingName,
		formError,
		toggle: (tag: ProjectTag) =>
			void setTag(tag.name, !tags.some((t) => t.name === tag.name), tag.color),
		addTag: () => void setTag(trimmedNewName, true, newColor),
		done: () => {
			if (router.canGoBack()) router.back();
		}
	};
}
