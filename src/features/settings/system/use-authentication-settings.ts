import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import type { CachedClient } from '@/core/networking/cached-client';
import { useCachedClient } from '@/core/networking/use-cached-client';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { PublicSetting } from '@/sdk/models/settings/Settings';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentName } from '@/stores/environments-store';
import { useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { parseWholeNumber } from '@/core/text';

export const AuthenticationSettingsValidation = {
	sessionTimeoutMinutes: { lowerBound: 15, upperBound: 525_600 },
	passwordMinLength: { lowerBound: 8, upperBound: 128 },

	sessionTimeoutError(rawValue: string): string | undefined {
		const minutes = parseWholeNumber(rawValue.trim());
		const { lowerBound, upperBound } = AuthenticationSettingsValidation.sessionTimeoutMinutes;
		if (minutes === undefined || minutes < lowerBound || minutes > upperBound) {
			return 'Session Timeout must be a whole number between 15 and 525600 minutes.';
		}
		return undefined;
	},

	passwordMinLengthError(rawValue: string): string | undefined {
		const length = parseWholeNumber(rawValue.trim());
		const { lowerBound, upperBound } = AuthenticationSettingsValidation.passwordMinLength;
		if (length === undefined || length < lowerBound || length > upperBound) {
			return 'Minimum Length must be a whole number from 8 to 128.';
		}
		return undefined;
	}
} as const;

export const passwordPolicyOptions = [
	{ label: 'Basic', value: 'basic' },
	{ label: 'Standard', value: 'standard' },
	{ label: 'Strong', value: 'strong' }
];

export type AuthenticationForm = {
	authLocalEnabled: boolean;
	authSessionTimeout: string;
	authPasswordPolicy: string;
	granularPasswordPolicy: boolean;
	authPasswordMinLength: string;
	authPasswordRequireUppercase: boolean;
	authPasswordRequireLowercase: boolean;
	authPasswordRequireNumber: boolean;
	authPasswordRequireSymbol: boolean;
	oidcEnabled: boolean;
	oidcProviderName: string;
	oidcIssuerUrl: string;
	oidcClientId: string;
	oidcClientSecret: string;
	oidcScopes: string;
	oidcGroupsClaim: string;
	oidcSkipTlsVerify: boolean;
	oidcAutoRedirectToProvider: boolean;
	oidcMergeAccounts: boolean;
	oidcProviderLogoUrl: string;
};

const initialForm: AuthenticationForm = {
	authLocalEnabled: true,
	authSessionTimeout: '1440',
	authPasswordPolicy: 'strong',
	granularPasswordPolicy: false,
	authPasswordMinLength: '12',
	authPasswordRequireUppercase: true,
	authPasswordRequireLowercase: true,
	authPasswordRequireNumber: true,
	authPasswordRequireSymbol: true,
	oidcEnabled: false,
	oidcProviderName: '',
	oidcIssuerUrl: '',
	oidcClientId: '',
	oidcClientSecret: '',
	oidcScopes: 'openid email profile',
	oidcGroupsClaim: '',
	oidcSkipTlsVerify: false,
	oidcAutoRedirectToProvider: false,
	oidcMergeAccounts: false,
	oidcProviderLogoUrl: ''
};

export function formFromSettings(dict: Record<string, string>): AuthenticationForm {
	const isTrue = (key: string) => dict[key]?.toLowerCase() === 'true';
	const notFalse = (key: string) => dict[key]?.toLowerCase() !== 'false';
	return {
		authLocalEnabled: isTrue('authLocalEnabled'),
		authSessionTimeout: dict.authSessionTimeout ?? '1440',
		authPasswordPolicy: dict.authPasswordPolicy ?? 'strong',
		granularPasswordPolicy: dict.authPasswordMinLength !== undefined,
		authPasswordMinLength: dict.authPasswordMinLength ?? '12',
		authPasswordRequireUppercase: notFalse('authPasswordRequireUppercase'),
		authPasswordRequireLowercase: notFalse('authPasswordRequireLowercase'),
		authPasswordRequireNumber: notFalse('authPasswordRequireNumber'),
		authPasswordRequireSymbol: notFalse('authPasswordRequireSymbol'),
		oidcEnabled: isTrue('oidcEnabled'),
		oidcProviderName: dict.oidcProviderName ?? '',
		oidcIssuerUrl: dict.oidcIssuerUrl ?? '',
		oidcClientId: dict.oidcClientId ?? '',
		oidcClientSecret: '',
		oidcScopes: dict.oidcScopes ?? 'openid email profile',
		oidcGroupsClaim: dict.oidcGroupsClaim ?? '',
		oidcSkipTlsVerify: isTrue('oidcSkipTlsVerify'),
		oidcAutoRedirectToProvider: isTrue('oidcAutoRedirectToProvider'),
		oidcMergeAccounts: isTrue('oidcMergeAccounts'),
		oidcProviderLogoUrl: dict.oidcProviderLogoUrl ?? ''
	};
}

const formKeys = Object.keys(initialForm) as (keyof AuthenticationForm)[];
const sameForm = (lhs: AuthenticationForm, rhs: AuthenticationForm) =>
	formKeys.every((key) => lhs[key] === rhs[key]);

async function fetchAuthenticationForm(
	client: ArcaneClient,
	environmentID: EnvironmentID
): Promise<{
	form: AuthenticationForm;
	hasStoredOidcSecret: boolean;
	oidcLocked: boolean;
}> {
	const dtos =
		(await client.apiGeneration()) === 'v3'
			? await client.settings.getGlobalSettings({ scope: 'authentication' })
			: await client.settings.getSettings({ envID: environmentID });
	const dict: Record<string, string> = {};
	for (const dto of dtos) dict[dto.key] = dto.value;
	const oidcLocked = PublicSetting.isLocked(dtos.find((dto) => dto.key === 'oidcEnabled'));
	return {
		form: formFromSettings(dict),
		hasStoredOidcSecret: (dict.oidcClientSecret ?? '') !== '',
		oidcLocked
	};
}

async function writeAuthenticationSettings(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	body: Record<string, string>
): Promise<void> {
	if ((await client.apiGeneration()) === 'v3') {
		await client.settings.updateGlobalSettings({ scope: 'authentication', body });
		return;
	}
	await client.rest.put<PublicSetting[]>(client.rest.environmentPath(environmentID, 'settings'), {
		body
	});
}

const clearableOidcKeys = [
	'oidcClientId',
	'oidcIssuerUrl',
	'oidcScopes',
	'oidcGroupsClaim',
	'oidcProviderName',
	'oidcProviderLogoUrl'
] as const;

export function authenticationSettingsBody(
	current: AuthenticationForm,
	original: AuthenticationForm | undefined
): Record<string, string> {
	const body: Record<string, string> = {
		authLocalEnabled: String(current.authLocalEnabled),
		...(current.granularPasswordPolicy
			? {
					authPasswordMinLength: current.authPasswordMinLength.trim(),
					authPasswordRequireUppercase: String(current.authPasswordRequireUppercase),
					authPasswordRequireLowercase: String(current.authPasswordRequireLowercase),
					authPasswordRequireNumber: String(current.authPasswordRequireNumber),
					authPasswordRequireSymbol: String(current.authPasswordRequireSymbol)
				}
			: { authPasswordPolicy: current.authPasswordPolicy }),
		authSessionTimeout: current.authSessionTimeout.trim(),
		oidcEnabled: String(current.oidcEnabled),
		oidcMergeAccounts: String(current.oidcMergeAccounts),
		oidcSkipTlsVerify: String(current.oidcSkipTlsVerify),
		oidcAutoRedirectToProvider: String(current.oidcAutoRedirectToProvider)
	};
	for (const key of clearableOidcKeys) {
		const trimmed = current[key].trim();
		const wasSet = original !== undefined && original[key].trim() !== '';
		if (trimmed !== '' || wasSet) body[key] = trimmed;
	}
	const secret = current.oidcClientSecret.trim();
	if (secret !== '') body.oidcClientSecret = secret;
	return body;
}

async function loadAuthenticationState(client: ArcaneClient, environmentID: EnvironmentID) {
	const { oidcLocked, ...loaded } = await fetchAuthenticationForm(client, environmentID);
	const status = await client.auth.oidcStatus().catch(() => undefined);
	return { ...loaded, oidcEnvForced: oidcLocked || status?.envForced === true };
}

async function persistAuthenticationSettings(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	body: Record<string, string>,
	cached: CachedClient | undefined
): Promise<void> {
	const path = client.rest.environmentPath(environmentID, 'settings');
	await writeAuthenticationSettings(client, environmentID, body);
	cached?.invalidate(environmentID, [path, `${path}*`]);
}

export function useAuthenticationSettings() {
	const client = useClientManager((s) => s.client);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const isServerWide = useClientManager((s) => s.apiGeneration === 'v3');
	const [environmentID, setEnvironmentID] = useState(activeEnvironmentID);
	const environmentName = useEnvironmentName(environmentID);
	const cached = useCachedClient();

	const [form, setForm] = useState<AuthenticationForm>(initialForm);
	const [originalState, setOriginalState] = useState<AuthenticationForm>();
	const [isLoading, setIsLoading] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();
	const [oidcEnvForced, setOidcEnvForced] = useState(false);
	const [hasStoredOidcSecret, setHasStoredOidcSecret] = useState(false);

	const loadRequest = useRef(0);
	const latestForm = useRef(form);
	useLayoutEffect(() => {
		latestForm.current = form;
	});

	const hasChanges = !isLoading && originalState !== undefined && !sameForm(form, originalState);
	useUnsavedChanges(hasChanges);
	if (environmentID !== activeEnvironmentID && !hasChanges && !isSaving)
		setEnvironmentID(activeEnvironmentID);

	const update = useCallback(
		<Key extends keyof AuthenticationForm>(key: Key, value: AuthenticationForm[Key]) => {
			setForm((current) => ({ ...current, [key]: value }));
		},
		[]
	);

	const loadSettings = useCallback(async () => {
		if (!client) return;
		loadRequest.current += 1;
		const request = loadRequest.current;
		setIsLoading(true);
		setFormError(undefined);
		setOriginalState(undefined);
		await withCleanup(
			async () => {
				try {
					const loaded = await loadAuthenticationState(client, environmentID);
					if (request !== loadRequest.current) return;
					setForm(loaded.form);
					setOidcEnvForced(loaded.oidcEnvForced);
					setHasStoredOidcSecret(loaded.hasStoredOidcSecret);
					setOriginalState(loaded.form);
				} catch (error) {
					if (request === loadRequest.current) setFormError(friendlyErrorMessage(error));
				}
			},
			() => {
				if (request === loadRequest.current) setIsLoading(false);
			}
		);
	}, [client, environmentID, setFormError]);

	useEffect(() => {
		void loadSettings();
	}, [loadSettings]);

	const revertChanges = useCallback(() => {
		if (!originalState) return;
		setForm(originalState);
		setFormError(undefined);
	}, [originalState, setFormError]);

	const save = useCallback(async () => {
		if (!client) return;
		const current = latestForm.current;
		const validationError =
			AuthenticationSettingsValidation.sessionTimeoutError(current.authSessionTimeout) ??
			(current.granularPasswordPolicy
				? AuthenticationSettingsValidation.passwordMinLengthError(current.authPasswordMinLength)
				: undefined);
		if (validationError) {
			setFormError(validationError);
			return;
		}

		const body = authenticationSettingsBody(current, originalState);
		const request = loadRequest.current;
		setIsSaving(true);
		setFormError(undefined);
		await withCleanup(
			async () => {
				try {
					await persistAuthenticationSettings(client, environmentID, body, cached);
					showToast(Toasts.success('Authentication settings saved'));
					if (request !== loadRequest.current) return;
					setOriginalState({ ...current, oidcClientSecret: '' });
					setForm((latest) =>
						latest.oidcClientSecret === current.oidcClientSecret
							? { ...latest, oidcClientSecret: '' }
							: latest
					);
					if (body.oidcClientSecret !== undefined) setHasStoredOidcSecret(true);
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	}, [client, environmentID, cached, originalState, setFormError]);

	return {
		form,
		update,
		isLoading,
		isSaving,
		formError,
		otherAgentName:
			isServerWide || environmentID === activeEnvironmentID ? undefined : environmentName,
		oidcEnvForced,
		oidcSecretPlaceholder: hasStoredOidcSecret ? 'Keep current value' : 'OIDC client secret',
		hasChanges,
		save,
		revertChanges
	};
}
