import { useState } from 'react';

import { sameEntries } from '@/core/edited-values';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useSettingsNavigation } from '@/features/settings/shared/settings-routes';
import { useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';

import {
	backendFieldVisible,
	formBody,
	jsonDisplayString,
	type BackendFormField
} from './dynamic-resource';
import { useRoutePayload, type DynamicFormPayload } from './dynamic-resource-routes';

function initialState(payload: DynamicFormPayload | undefined) {
	const values: Record<string, string> = {};
	const toggles: Record<string, boolean> = {};
	for (const field of payload?.fields ?? []) {
		const current = payload?.initial?.values[field.id];
		switch (field.type.kind) {
			case 'toggle':
				toggles[field.id] = typeof current === 'boolean' ? current : false;
				break;
			case 'secure':
				break;
			case 'choice':
				values[field.id] = typeof current === 'string' ? current : (field.type.options[0] ?? '');
				break;
			case 'text':
			case 'multiline':
			case 'number':
				if (current !== undefined && current !== null)
					values[field.id] = jsonDisplayString(current);
		}
	}
	return { values, toggles };
}

export function useDynamicForm() {
	const nav = useSettingsNavigation();
	const payload = useRoutePayload<DynamicFormPayload>();
	const [initial] = useState(() => initialState(payload));
	const [state, setState] = useState(initial);
	const leave = useUnsavedChanges(
		!sameEntries(state.values, initial.values) || !sameEntries(state.toggles, initial.toggles)
	);
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();

	const fields = (payload?.fields ?? []).filter((field) =>
		backendFieldVisible(field, state.values)
	);
	const isEditing = payload?.initial !== undefined;

	const canSave =
		isEditing ||
		fields.every(
			(field) =>
				!field.required ||
				field.type.kind === 'toggle' ||
				(state.values[field.id] ?? '').trim() !== ''
		);

	const placeholder = (field: BackendFormField, fallback: string) => {
		if (isEditing && !field.clearable && payload?.initial?.values[field.id] === undefined)
			return 'Leave blank to keep current value';
		return field.placeholder === '' ? fallback : field.placeholder;
	};

	const save = async () => {
		if (!payload) return;
		setIsSaving(true);
		setFormError(undefined);
		await withCleanup(
			async () => {
				try {
					await payload.onSubmit(formBody(state.values, state.toggles, fields));
					leave();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	return {
		title: payload?.title ?? '',
		fields,
		value: (id: string) => state.values[id] ?? '',
		setValue: (id: string, text: string) =>
			setState((s) => ({ ...s, values: { ...s.values, [id]: text } })),
		toggle: (id: string) => state.toggles[id] ?? false,
		setToggle: (id: string, isOn: boolean) =>
			setState((s) => ({ ...s, toggles: { ...s.toggles, [id]: isOn } })),
		placeholder,
		isSaving,
		formError,
		saveDisabled: isSaving || !canSave,
		save,
		cancel: nav.back
	};
}

export type DynamicFormModel = ReturnType<typeof useDynamicForm>;
