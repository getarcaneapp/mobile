import type { DeploymentService, DeploymentServicePhase } from '@/core/deployment-progress';

export type DeploymentServiceTone = 'idle' | 'active' | 'done' | 'failed' | 'ended';

const phaseStatus: Record<DeploymentServicePhase, { label: string; tone: DeploymentServiceTone }> =
	{
		waiting: { label: 'Waiting', tone: 'idle' },
		pulling: { label: 'Pulling image', tone: 'active' },
		building: { label: 'Building image', tone: 'active' },
		ready: { label: 'Image ready', tone: 'idle' },
		creating: { label: 'Creating', tone: 'active' },
		created: { label: 'Created', tone: 'idle' },
		starting: { label: 'Starting', tone: 'active' },
		checking: { label: 'Checking health', tone: 'active' },
		stopping: { label: 'Stopping', tone: 'active' },
		running: { label: 'Running', tone: 'done' },
		finished: { label: 'Finished', tone: 'done' },
		pulled: { label: 'Pulled', tone: 'done' },
		failed: { label: 'Failed', tone: 'failed' },
		partial: { label: 'Partly running', tone: 'ended' },
		stopped: { label: 'Not running', tone: 'ended' },
		notStarted: { label: 'Not started', tone: 'ended' },
		notPulled: { label: 'Not pulled', tone: 'ended' },
		interrupted: { label: 'Interrupted', tone: 'ended' },
		cancelled: { label: 'Cancelled', tone: 'ended' },
		unknown: { label: 'Unknown', tone: 'ended' }
	};

export const toneSymbols = {
	idle: 'clock',
	done: 'checkmark.circle.fill',
	failed: 'exclamationmark.circle.fill',
	ended: 'minus.circle.fill'
} as const satisfies Record<Exclude<DeploymentServiceTone, 'active'>, string>;

export function deploymentServiceTone(service: DeploymentService): DeploymentServiceTone {
	return phaseStatus[service.phase].tone;
}

export function deploymentServiceDetail(service: DeploymentService): string {
	if (service.message) return service.message;
	if (service.phase === 'pulling' && service.layersTotal !== undefined) {
		const step = service.layerStep === 'extracting' ? 'Extracting' : 'Downloading';
		const noun = service.layersTotal === 1 ? 'layer' : 'layers';
		return `${step} ${service.layersDone ?? 0} of ${service.layersTotal} ${noun}`;
	}
	return phaseStatus[service.phase].label;
}
