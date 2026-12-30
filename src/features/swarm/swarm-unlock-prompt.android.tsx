import { PromptDialog } from './swarm-dialogs';
import type { SwarmUnlockModel } from './use-swarm-unlock';

export function SwarmUnlockPrompt({ unlock }: { unlock: SwarmUnlockModel }) {
	return (
		<PromptDialog
			visible={unlock.isPresented}
			title="Unlock Swarm"
			message="Enter the key shown when autolock was enabled."
			fields={[
				{
					placeholder: 'Unlock key',
					value: unlock.key,
					onChangeText: unlock.setKey,
					secure: true
				}
			]}
			confirmTitle="Unlock"
			onConfirm={unlock.commit}
			onCancel={unlock.cancel}
		/>
	);
}
