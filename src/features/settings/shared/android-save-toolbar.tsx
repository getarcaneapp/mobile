import { M3Section, TextButtonRow } from './android-material';
import { AndroidToolbar, type AndroidToolbarItem } from './android-toolbar';
import { saveActionState, type DiscardChangesProps, type SaveToolbarProps } from './save-action';

export function AndroidSaveToolbar({
	title = 'Save',
	onSave,
	items = [],
	alwaysVisible = false,
	...action
}: SaveToolbarProps & { items?: AndroidToolbarItem[]; alwaysVisible?: boolean }) {
	const { isVisible, saveDisabled } = saveActionState(action);
	const save: AndroidToolbarItem = action.isSaving
		? { kind: 'spinner', id: 'save', label: 'Saving' }
		: {
				kind: 'button',
				id: 'save',
				label: title,
				icon: 'checkmark',
				disabled: saveDisabled,
				onPress: onSave
			};
	const visible = isVisible || alwaysVisible ? [save, ...items] : items;
	if (visible.length === 0) return null;
	return <AndroidToolbar items={visible} />;
}

export function DiscardChangesRow({ onDiscard, ...action }: DiscardChangesProps) {
	const { discardDisabled } = saveActionState(action);
	if (!action.hasChanges) return null;
	return (
		<TextButtonRow
			title="Discard Changes"
			destructive
			disabled={discardDisabled}
			onPress={onDiscard}
		/>
	);
}

export function DiscardChangesSection(props: DiscardChangesProps) {
	if (!props.hasChanges) return null;
	return (
		<M3Section>
			<DiscardChangesRow {...props} />
		</M3Section>
	);
}
