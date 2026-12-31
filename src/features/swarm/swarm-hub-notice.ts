import type {
	UnavailableAction,
	UnavailableViewProps
} from '@/ui/components/unavailable-view.types';

import type { SwarmHub } from './load-swarm-hub';

type HubNoticeOptions = {
	environmentName: string;
	isChecking: boolean;
	checkAgain: () => void;
	unlock: { canUnlock: boolean; isUnlocking: boolean; begin: () => void };
	leave: { canLeave: boolean; isLeaving: boolean; requestLeave: () => void };
};

export function swarmHubNotice(
	hub: SwarmHub,
	{ environmentName, isChecking, checkAgain, unlock, leave }: HubNoticeOptions
): UnavailableViewProps | undefined {
	const check: UnavailableAction = {
		title: 'Check Again',
		onPress: checkAgain,
		isBusy: isChecking,
		disabled: unlock.isUnlocking || leave.isLeaving
	};
	switch (hub.state) {
		case 'active':
			return undefined;
		case 'locked':
			return {
				title: 'Swarm Locked',
				systemImage: 'lock.fill',
				description: unlock.canUnlock
					? `Enter the unlock key so ${environmentName} can rejoin its swarm.`
					: `${environmentName} can't rejoin its swarm until someone with permission enters the unlock key.`,
				actions: [
					...(unlock.canUnlock
						? [
								{
									title: 'Unlock Swarm',
									onPress: unlock.begin,
									isBusy: unlock.isUnlocking,
									disabled: leave.isLeaving
								}
							]
						: []),
					check,
					...(hub.canForceLeave && leave.canLeave
						? [
								{
									title: 'Leave Swarm',
									onPress: leave.requestLeave,
									isBusy: leave.isLeaving,
									disabled: unlock.isUnlocking,
									isDestructive: true
								}
							]
						: [])
				]
			};
		case 'starting':
			return {
				title: 'Swarm Starting',
				systemImage: 'square.stack.3d.up',
				description: `The swarm on ${environmentName} isn't ready yet.`,
				actions: [check]
			};
		case 'inactive':
			return {
				title: 'Not in a Swarm',
				systemImage: 'square.stack.3d.up.slash',
				description: `${environmentName} isn't part of a Docker swarm. Set one up in Arcane on the web.`,
				actions: [check]
			};
		case 'uncertain':
			return {
				title: 'No Active Swarm',
				systemImage: 'square.stack.3d.up.slash',
				description: `${environmentName} isn't in a swarm, or its swarm is locked.`,
				actions: [check]
			};
		case 'unavailable':
			return {
				title: "Couldn't Load Swarm",
				systemImage: 'exclamationmark.triangle',
				description: hub.errorMessage,
				actions: [{ title: 'Try Again', onPress: checkAgain, isBusy: isChecking }]
			};
	}
}
