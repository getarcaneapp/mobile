import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useId, useRef, useState } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';

import { useAppLock } from '@/core/app-lock/app-lock-store';
import { deepEqual } from '@/core/deep-equal';

import { presentDeleteConfirmation } from './delete-confirmation/presenter';
import { createLeavePrompts } from './leave-prompts';

const leavePrompts = createLeavePrompts(({ onDiscard, onClose }) => {
	void KeyboardController.dismiss();
	return presentDeleteConfirmation(
		{
			title: 'Discard unsaved changes?',
			actions: [{ title: 'Discard', action: onDiscard }],
			cancelTitle: 'Keep Editing',
			dismissOnConfirm: false
		},
		{ onDismiss: onClose }
	);
});

export function useUnsavedChanges(
	hasChanges: boolean,
	{ isValid = true, onDiscard }: { isValid?: boolean; onDiscard?: () => void } = {}
): (run?: () => void | Promise<boolean>) => void {
	const id = useId();
	const navigation = useNavigation();
	const isMounted = useRef(false);
	const [isReleased, setIsReleased] = useState(false);
	if (isReleased && !hasChanges) setIsReleased(false);
	const isGuarding = hasChanges && isValid && !isReleased;

	const stopPreventing = usePreventRemove(isGuarding, ({ data, repeat }) => {
		if (useAppLock.getState().isLocked) return;
		leavePrompts.ask(id, {
			action: data.action,
			release: () => {
				setIsReleased(true);
				onDiscard?.();
			},
			replay: repeat
		});
	});

	useEffect(() => {
		if (!isValid) leavePrompts.drop(id);
		else if (!isGuarding) leavePrompts.settle(id);
	}, [id, isGuarding, isValid]);

	useEffect(() => {
		isMounted.current = true;
		return () => {
			isMounted.current = false;
			leavePrompts.drop(id);
		};
	}, [id]);

	return (run) => {
		if (!isMounted.current) return;
		leavePrompts.drop(id);
		setIsReleased(true);
		stopPreventing();
		if (!run) {
			if (navigation.canGoBack()) navigation.goBack();
			return;
		}
		void run()?.then((hasLeft) => {
			if (!hasLeft && isMounted.current) setIsReleased(false);
		});
	};
}

export function useChangedSinceOpen(values: object): boolean {
	const [initial] = useState(values);
	return !deepEqual(values, initial);
}
