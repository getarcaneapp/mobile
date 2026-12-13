import { useAdvancedFeatures } from '@/core/advanced-features';
import { useClientManager } from '@/stores/client-manager';
import { useBackupNavigation } from './backup-routes';
import { useBackupSessionScope, useGlobalPermissions } from './backup-scope';
import { useProjectSchedulesSupport } from './use-project-schedules';

export function useBackupSettings() {
	const permissions = useGlobalPermissions();
	const nav = useBackupNavigation();
	useBackupSessionScope();
	const canManage = permissions.isGlobalAdmin && permissions.has('system-backups:manage');
	const [advanced] = useAdvancedFeatures();
	const canRecoveryKey = permissions.has('system-backups:recovery-key');
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const showsPolicies = canManage && advanced;
	const showsProjectPolicies = useProjectSchedulesSupport(showsPolicies && isV3);
	return {
		canManage,
		showsPolicies,
		showsProjectPolicies,
		canListS3: permissions.has('s3-destinations:list'),
		canRecoveryKey,
		canVerifyRecoveryKey: isV3 && canRecoveryKey && permissions.isGlobalAdmin,
		showsRecovery: canManage || canRecoveryKey,
		openSystemPolicies: () => nav.openPolicies({ kind: 'system' }),
		openVolumePolicies: () => nav.openPolicies({ kind: 'systemVolumes' }),
		openProjectPolicies: nav.openProjectPolicies,
		openS3: nav.openS3,
		openRecoveryKey: nav.openRecoveryKey,
		openVerifyRecoveryKey: nav.openVerifyRecoveryKey,
		openDiscover: nav.openDiscover
	};
}
