import { usePermissionCheck } from '@/core/auth/permissions';
import { podmanEnvironmentID } from '@/core/auth/access';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { usePodmanStatusStore } from '@/stores/podman-status-store';

import { PodmanScreen } from './podman-screen';

export function PodmanDestination() {
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const activeEnvironmentName = useClientManager((s) => s.activeEnvironmentName);
	const podmanEnvironmentIDs = usePodmanStatusStore((s) => s.detectedEnvironmentIDs);
	const can = usePermissionCheck();
	const environmentID =
		podmanEnvironmentID({ activeEnvironmentID, podmanEnvironmentIDs }, (id) =>
			can(Permission.Podman.read, id)
		) ?? activeEnvironmentID;
	const name = useEnvironmentsStore((s) => s.displayName(environmentID));
	return (
		<PodmanScreen
			key={environmentID}
			environmentID={environmentID}
			environmentName={
				environmentID === activeEnvironmentID ? activeEnvironmentName : (name ?? environmentID)
			}
		/>
	);
}
