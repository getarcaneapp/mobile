export type SaveActionProps = {
	hasChanges: boolean;
	isSaving: boolean;
	canSave?: boolean;
	isInteractionDisabled?: boolean;
};

export type SaveToolbarProps = SaveActionProps & {
	title?: string;
	onSave: () => void;
};

export type DiscardChangesProps = SaveActionProps & { onDiscard: () => void };

export function saveActionState({
	hasChanges,
	isSaving,
	canSave = true,
	isInteractionDisabled = false
}: SaveActionProps) {
	return {
		isVisible: hasChanges || isSaving,
		saveDisabled: !hasChanges || !canSave || isSaving || isInteractionDisabled,
		discardDisabled: isSaving || isInteractionDisabled
	};
}
