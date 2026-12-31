import { expect, it } from 'vite-plus/test';

import type { SwarmHub } from '../load-swarm-hub';
import { swarmHubNotice } from '../swarm-hub-notice';

const noop = () => {};

function notice(
	hub: SwarmHub,
	{ canUnlock = false, canLeave = false, isUnlocking = false, isLeaving = false } = {}
) {
	const result = swarmHubNotice(hub, {
		environmentName: 'Homelab',
		isChecking: false,
		checkAgain: noop,
		unlock: { canUnlock, isUnlocking, begin: noop },
		leave: { canLeave, isLeaving, requestLeave: noop }
	});
	return {
		title: result?.title,
		description: result?.description,
		actions: result?.actions?.map((action) => action.title),
		usable: result?.actions
			?.filter((action) => !action.isBusy && !action.disabled)
			.map((action) => action.title)
	};
}

const locked: SwarmHub = { state: 'locked', canForceLeave: true };

it('offers to unlock and leave a locked swarm with permission', () => {
	expect(notice(locked, { canUnlock: true, canLeave: true })).toMatchObject({
		title: 'Swarm Locked',
		description: 'Enter the unlock key so Homelab can rejoin its swarm.',
		actions: ['Unlock Swarm', 'Check Again', 'Leave Swarm']
	});
});

it('only offers to check again without permission', () => {
	expect(notice(locked)).toMatchObject({
		title: 'Swarm Locked',
		description:
			"Homelab can't rejoin its swarm until someone with permission enters the unlock key.",
		actions: ['Check Again']
	});
});

it('hides leaving on servers that refuse it while locked', () => {
	expect(
		notice({ state: 'locked', canForceLeave: false }, { canUnlock: true, canLeave: true }).actions
	).toEqual(['Unlock Swarm', 'Check Again']);
});

it('blocks the other actions while one is running', () => {
	const allowed = { canUnlock: true, canLeave: true };
	expect(notice(locked, { ...allowed, isUnlocking: true }).usable).toEqual([]);
	expect(notice(locked, { ...allowed, isLeaving: true }).usable).toEqual([]);
});

it('mentions setting up a swarm only when there certainly is none', () => {
	const states: SwarmHub[] = [
		locked,
		{ state: 'starting' },
		{ state: 'uncertain' },
		{ state: 'unavailable', errorMessage: 'offline' }
	];
	for (const hub of states) expect(notice(hub).description).not.toContain('Set one up');
	expect(notice({ state: 'inactive' }).description).toContain('Set one up');
});

it('has no notice for an active swarm', () => {
	expect(notice({ state: 'active' }).title).toBeUndefined();
});
