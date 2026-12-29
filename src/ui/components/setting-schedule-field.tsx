import { ScheduleField } from './schedule-field';
import { useDraft, type EnvironmentSettingsDraft } from './settings-form-draft';
import type { SettingFieldDef } from './settings-form.types';

export function SettingScheduleField({
	field,
	draft
}: {
	field: SettingFieldDef;
	draft: EnvironmentSettingsDraft;
}) {
	const value = useDraft(draft, (s) => s.values[field.key] ?? '');
	const environmentID = useDraft(draft, (s) =>
		s.isMulti ? undefined : s.scope || s.environmentID
	);
	return (
		<ScheduleField
			title={field.label}
			value={value}
			onChange={(next) => draft.getState().setValue(field.key, next)}
			environmentID={environmentID}
		/>
	);
}
