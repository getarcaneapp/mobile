export type BlockedLeave = {
	action: object;
	release: () => void;
	replay: () => void;
};

type PromptHandlers = { onDiscard: () => void; onClose: () => void };

export function createLeavePrompts(present: (handlers: PromptHandlers) => () => void) {
	const blocked = new Map<string, BlockedLeave>();
	let closePrompt: (() => void) | undefined;

	const onClose = () => {
		blocked.clear();
		closePrompt = undefined;
	};

	const onDiscard = () => {
		const leaves = [...blocked.values()];
		blocked.clear();
		for (const leave of leaves) leave.release();
		const replayed = new Set<object>();
		for (const leave of leaves) {
			if (replayed.has(leave.action)) continue;
			replayed.add(leave.action);
			leave.replay();
		}
	};

	const withdraw = (guardID: string): BlockedLeave | undefined => {
		const leave = blocked.get(guardID);
		if (!leave) return undefined;
		blocked.delete(guardID);
		if (blocked.size > 0) return undefined;
		closePrompt?.();
		return leave;
	};

	return {
		ask(guardID: string, leave: BlockedLeave) {
			blocked.set(guardID, leave);
			if (!closePrompt) closePrompt = present({ onDiscard, onClose });
		},
		drop(guardID: string) {
			withdraw(guardID);
		},
		settle(guardID: string) {
			withdraw(guardID)?.replay();
		}
	};
}
