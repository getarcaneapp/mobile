import {
	accessSurfaceIDs,
	isEnvironmentScoped,
	requiresAccessSurface,
	requiresAdmin,
	type AppTab
} from '@/core/app-tab';
import { isAdvancedTab } from '@/core/advanced-tabs';
import type { APIGeneration } from '@/sdk/client/apiGeneration';
import type { ServerCapabilities } from '@/sdk/client/ServerCapabilities';
import { Group } from '@/sdk/models/group/Group';
import { PermissionsManifest } from '@/sdk/models/role/PermissionsManifest';
import type { PublicSetting } from '@/sdk/models/settings/Settings';
import { User } from '@/sdk/models/user/User';

export interface LoginCapabilities {
	localAuthEnabled: boolean;
	ldapEnabled: boolean;
	oidcEnabled: boolean;
	oidcProviderName: string;
	oidcProviderLogoURL: string;
}

export const LoginCapabilities = {
	fromPublicSettings(publicSettings: readonly PublicSetting[]): LoginCapabilities {
		const values = new Map<string, string>();
		for (const setting of publicSettings) values.set(setting.key, setting.value);
		const localAuthValue = values.get('authLocalEnabled')?.trim().toLowerCase();
		const ldapEnabled = values.get('ldapEnabled')?.trim().toLowerCase() === 'true';
		return {
			localAuthEnabled: localAuthValue !== 'false' || ldapEnabled,
			ldapEnabled,
			oidcEnabled: values.get('oidcEnabled')?.trim().toLowerCase() === 'true',
			oidcProviderName: values.get('oidcProviderName') ?? '',
			oidcProviderLogoURL: values.get('oidcProviderLogoUrl') ?? ''
		};
	}
} as const;

export interface AccessContext {
	currentUser: User | undefined;
	serverCapabilities: ServerCapabilities | undefined;
	permissionsManifest: PermissionsManifest | undefined;
	activeEnvironmentID: string;
	allEnvironmentsPreview: boolean;
	advancedFeatures: boolean;
	apiGeneration?: APIGeneration;
	podmanEnvironmentIDs?: ReadonlySet<string>;
}

export function podmanEnvironmentID(
	context: Pick<AccessContext, 'activeEnvironmentID' | 'podmanEnvironmentIDs'>,
	canRead: (id: string) => boolean
): string | undefined {
	const ids = context.podmanEnvironmentIDs;
	if (!ids) return undefined;
	if (ids.has(context.activeEnvironmentID) && canRead(context.activeEnvironmentID))
		return context.activeEnvironmentID;
	return [...ids].sort().find(canRead);
}

export function canAccessTab(tab: AppTab, context: AccessContext): boolean {
	const user = context.currentUser;
	if (!user) return false;
	if (!context.advancedFeatures && isAdvancedTab(tab)) return false;

	switch (tab) {
		case 'federatedCredentials':
			return User.hasPermission(user, 'federated:list');
		case 'groups':
			if (context.apiGeneration !== 'v3' || !Group.isSupported(context.permissionsManifest))
				return false;
			break;
		case 'search':
			return context.apiGeneration === 'v3';
		case 'systemBackups':
			return User.isGlobalAdmin(user) && User.hasPermission(user, 'system-backups:read');
		case 'podman':
			if (
				context.apiGeneration !== 'v3' ||
				!podmanEnvironmentID(context, (id) => User.hasPermission(user, 'podman:read', id))
			)
				return false;
			break;
		default:
			break;
	}

	const manifest = context.permissionsManifest;
	const surfaces = accessSurfaceIDs(tab).filter((id) =>
		manifest?.accessSurfaces.some((surface) => surface.id === id)
	);
	if (requiresAccessSurface(tab) && surfaces.length === 0) return false;
	if (manifest && surfaces.length > 0) {
		const scopes =
			context.allEnvironmentsPreview && isEnvironmentScoped(tab)
				? [...new Set([context.activeEnvironmentID, ...User.accessibleEnvironmentIDs(user)])]
				: [context.activeEnvironmentID];
		return scopes.some((scope) =>
			surfaces.some((surfaceID) =>
				PermissionsManifest.canAccessSurface(manifest, surfaceID, user, scope)
			)
		);
	}

	return User.isAdmin(user) || !requiresAdmin(tab);
}
