import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { OidcRoleMapping } from '@/sdk/models/role/OidcRoleMapping';
import type { Role } from '@/sdk/models/role/Role';
import { useClientManager } from '@/stores/client-manager';

import { collectAllEnvironments, collectAllRoles, useIsGlobalAdmin } from './rbac-models';

export function useOIDCRoleMappings() {
	const canView = useIsGlobalAdmin();

	const [mappings, setMappings] = useState<OidcRoleMapping[]>([]);
	const [availableRoles, setAvailableRoles] = useState<Role[]>([]);
	const [availableEnvironments, setAvailableEnvironments] = useState<Environment[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const mappingsRef = useRef(mappings);
	useLayoutEffect(() => {
		mappingsRef.current = mappings;
	});

	const load = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		if (mappingsRef.current.length === 0) setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					const [loadedMappings, roles, environments] = await Promise.all([
						client.oidcRoleMappings.list(),
						collectAllRoles(client),
						collectAllEnvironments(client)
					]);
					setMappings(loadedMappings);
					setAvailableRoles(roles);
					setAvailableEnvironments(environments);
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	return {
		canView,
		mappings,
		availableEnvironments,
		isLoading,
		errorMessage,
		load,
		roleFor: (mapping: OidcRoleMapping) => availableRoles.find((role) => role.id === mapping.roleId)
	};
}

export type OIDCRoleMappingsModel = ReturnType<typeof useOIDCRoleMappings>;
