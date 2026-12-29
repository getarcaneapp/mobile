import { useState } from 'react';

import { serviceImage } from '@/features/compose/compose-actions';
import { ComposeDocument } from '@/features/compose/model/compose-document';

import { parseEnvDefaults } from './project-model';

export type ProjectDraftFile = 'compose' | 'env';

export const projectDraftFileNames: Record<ProjectDraftFile, string> = {
	compose: 'compose.yaml',
	env: '.env'
};

export const draftFileDetailLines = 4;
const maximumVariableNames = 6;

function serviceLines(document: ComposeDocument): string[] {
	return document.services.map((service) => {
		const image = serviceImage(document, service);
		return image === undefined ? service : `${service} · ${image}`;
	});
}

export function composeFileDetail(text: string): string {
	if (text.trim() === '') return 'Empty';
	const document = ComposeDocument.tryParse(text);
	const services = document ? serviceLines(document) : [];
	if (services.length === 0) {
		return text
			.split('\n')
			.map((line) => line.trimEnd())
			.filter((line) => line !== '')
			.slice(0, draftFileDetailLines)
			.join('\n');
	}
	if (services.length <= draftFileDetailLines) return services.join('\n');
	const shown = services.slice(0, draftFileDetailLines - 1);
	return [...shown, `+${services.length - shown.length} more`].join('\n');
}

export function envFileDetail(text: string): string {
	const names = Object.keys(parseEnvDefaults(text)).map((name) =>
		name.startsWith('export ') ? name.slice('export '.length).trim() : name
	);
	if (names.length === 0) return 'No variables';
	const shown = names.slice(0, maximumVariableNames).join(', ');
	const remaining = names.length - maximumVariableNames;
	return remaining > 0 ? `${shown} +${remaining} more` : shown;
}

export function useDraftFileDetails(
	compose: string,
	env: string,
	isEditing: boolean
): Record<ProjectDraftFile, string> {
	const [settled, setSettled] = useState({ compose, env });
	if (!isEditing && (settled.compose !== compose || settled.env !== env)) {
		setSettled({ compose, env });
	}
	return { compose: composeFileDetail(settled.compose), env: envFileDetail(settled.env) };
}
