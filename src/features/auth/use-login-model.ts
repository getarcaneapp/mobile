import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import {
	ConnectionProfileSync,
	SavedConnectionCredential,
	type ConnectionProfile
} from '@/core/connection-profiles/connection-profile-sync';
import { normalizedTOTPCode } from '@/core/auth/totp';
import { ConnectionProfileCopy } from '@/core/connection-profiles/connection-profile-copy';
import { proxyAuthenticationMessage } from '@/core/errors';
import { hostAndPort } from '@/core/networking/server-identity';
import { ArcanePasskeyAuthenticator } from '@/sdk/passkeys/ArcanePasskeyAuthenticator';
import { useClientManager } from '@/stores/client-manager';
import { useConnectionProfileSelection } from '@/stores/connection-profile-selection';
import { useConnectionProfileStore } from '@/stores/connection-profile-store';
import { useLaunchSplash } from '@/stores/launch-splash-store';
import { useAccentColor } from '@/theme/accent';
import { showToast, Toasts } from '@/ui/toast';

export type LoginField = 'serverURL' | 'username' | 'password' | 'mfaCode';

type PendingPasswordCredentialChange = { serverURL: string; username: string; password: string };

export type SavedSignInOffer = {
	profile: ConnectionProfile;
	credential: SavedConnectionCredential;
};

const passwordManagerOffered = new Set<string>();

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function mfaSubtitle(offersPasskey: boolean, usesTOTP: boolean): string {
	if (offersPasskey) return `Use a passkey or ${usesTOTP ? 'authenticator' : 'recovery'} code`;
	return usesTOTP ? 'Enter the code from your authenticator app' : 'Enter a recovery code';
}

export function useLoginModel() {
	const router = useRouter();
	const brandColor = useAccentColor();
	const manager = useClientManager(
		useShallow((s) => ({
			serverURL: s.serverURL,
			parsedServerURL: s.parsedServerURL,
			authState: s.authState,
			isLoading: s.isLoading,
			isStartingDemo: s.isStartingDemo,
			isOIDCSigningIn: s.isOIDCSigningIn,
			isPasskeySigningIn: s.isPasskeySigningIn,
			errorMessage: s.errorMessage,
			isProxyBlocked: s.isProxyBlocked,
			pendingMFAChallenge: s.pendingMFAChallenge,
			loginCapabilities: s.loginCapabilities,
			demoExpiredMessage: s.demoExpiredMessage,
			clientGeneration: s.clientGeneration
		}))
	);
	const credentialProfileIDs = useConnectionProfileStore((s) => s.credentialProfileIDs);
	const isLaunchSplashPresented = useLaunchSplash((s) => s.isPresented);
	const currentServerHasHeaders = useConnectionProfileStore((s) => {
		const profile = s.profile(manager.serverURL);
		return profile !== undefined && s.headerProfileIDs.has(profile.id);
	});

	const mode: 'setup' | 'login' = manager.authState === 'setup' ? 'setup' : 'login';

	const [serverURL, setServerURLState] = useState(manager.serverURL);
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [mfaCode, setMFACode] = useState('');
	const [recoveryTransactionID, setRecoveryTransactionID] = useState<string>();
	const [showSetup, setShowSetup] = useState(false);
	const [showsPasswordForm, setShowsPasswordForm] = useState(false);
	const [savedSignInOffer, setSavedSignInOffer] = useState<SavedSignInOffer>();
	const [isUsingSavedSignIn, setIsUsingSavedSignIn] = useState(false);
	const [focusedField, setFocusedField] = useState<LoginField | null>(null);
	const [fieldsRevision, setFieldsRevision] = useState(0);
	const pendingPasswordCredentialChange = useRef<PendingPasswordCredentialChange | undefined>(
		undefined
	);
	const savedSignInAttemptID = useRef<number | undefined>(undefined);
	const focusImpl = useRef<(field: LoginField | null) => void>(() => {});
	const latest = useRef({ username, password });
	useLayoutEffect(() => {
		latest.current = { username, password };
	});

	const isSetupMode = mode === 'setup' || showSetup;
	const isLocalAuthAvailable = manager.loginCapabilities?.localAuthEnabled ?? true;
	const isOIDCAvailable = manager.loginCapabilities?.oidcEnabled === true;
	const shouldShowPasswordFields = isLocalAuthAvailable && (!isOIDCAvailable || showsPasswordForm);

	const challenge = manager.pendingMFAChallenge;
	const offersTOTP = challenge?.methods.includes('totp') === true;
	const offersMFAPasskey =
		challenge?.methods.includes('passkey') === true &&
		(!offersTOTP ||
			ArcanePasskeyAuthenticator.serverOrigin(manager.parsedServerURL ?? '') !== undefined);
	const usesTOTP = offersTOTP && recoveryTransactionID !== challenge?.transactionId;
	const enteredMFACode = usesTOTP ? normalizedTOTPCode(mfaCode) : mfaCode.trim() || undefined;

	const showsProxyNotice =
		manager.isProxyBlocked &&
		!isSetupMode &&
		!manager.isStartingDemo &&
		!manager.pendingMFAChallenge;

	const focus = (field: LoginField | null) => {
		if (field === null) setFocusedField(null);
		focusImpl.current(field);
	};

	const assignFields = (next: {
		serverURL?: string;
		username?: string;
		password?: string;
		mfaCode?: string;
	}) => {
		if (next.serverURL !== undefined) setServerURLState(next.serverURL);
		if (next.username !== undefined) setUsername(next.username);
		if (next.password !== undefined) setPassword(next.password);
		if (next.mfaCode !== undefined) setMFACode(next.mfaCode);
		setFieldsRevision((r) => r + 1);
	};

	const setServerURL = (value: string) => {
		setServerURLState(value);
		if (useClientManager.getState().errorMessage !== undefined)
			useClientManager.getState().setErrorMessage(undefined);
	};

	const resetPasswordSignIn = () => {
		pendingPasswordCredentialChange.current = undefined;
		setSavedSignInOffer(undefined);
		assignFields({ username: '', password: '' });
		setShowsPasswordForm(false);
		setIsUsingSavedSignIn(false);
		savedSignInAttemptID.current = undefined;
	};

	const offerSavedCredential = (profile: ConnectionProfile | undefined) => {
		resetPasswordSignIn();
		if (!useClientManager.getState().isLocalAuthAvailable() || !profile) return;
		try {
			const credential = useConnectionProfileStore.getState().savedCredential(profile);
			if (credential) setSavedSignInOffer({ profile, credential });
			else if (Platform.OS === 'android') offerPasswordManagerCredential(profile);
		} catch (error) {
			showToast(Toasts.error(errorText(error)));
		}
	};

	const offerPasswordManagerCredential = (profile: ConnectionProfile) => {
		if (passwordManagerOffered.has(profile.id)) return;
		passwordManagerOffered.add(profile.id);
		void (async () => {
			const credential = await useConnectionProfileStore
				.getState()
				.pickPasswordManagerCredential(profile);
			if (!credential) return;
			const { username: u, password: p } = latest.current;
			if (u || p) return;
			if (
				useConnectionProfileStore.getState().profile(useClientManager.getState().serverURL)?.id !==
				profile.id
			)
				return;
			applySavedSignIn({ profile, credential });
		})();
	};

	const savePasswordSignIn = (pending: PendingPasswordCredentialChange) => {
		const state = useClientManager.getState();
		if (state.authState !== 'authenticated') return;
		try {
			if (
				ConnectionProfileSync.normalizedServerURL(state.serverURL) !==
				ConnectionProfileSync.normalizedServerURL(pending.serverURL)
			) {
				return;
			}
		} catch {
			return;
		}
		try {
			const credential = SavedConnectionCredential.make(pending.username, pending.password);
			useConnectionProfileStore.getState().saveConnectedServer(pending.serverURL, credential);
		} catch (error) {
			showToast(Toasts.error(errorText(error)));
		}
	};

	const performPasswordSignIn = async (pending: PendingPasswordCredentialChange) => {
		await useClientManager.getState().login(pending.username, pending.password);
		const state = useClientManager.getState();
		if (state.authState === 'authenticated') {
			pendingPasswordCredentialChange.current = undefined;
			savePasswordSignIn(pending);
		} else if (state.pendingMFAChallenge === undefined) {
			pendingPasswordCredentialChange.current = undefined;
		}
	};

	const applySavedSignIn = (offer: SavedSignInOffer) => {
		setSavedSignInOffer(undefined);
		focus(null);
		assignFields({ username: offer.credential.username, password: offer.credential.password });
		setShowsPasswordForm(true);
		setIsUsingSavedSignIn(true);
		const attemptID = Date.now() + Math.random();
		savedSignInAttemptID.current = attemptID;
		void (async () => {
			await useClientManager.getState().refreshLoginCapabilities();
			if (savedSignInAttemptID.current !== attemptID) return;
			const state = useClientManager.getState();
			if (!state.isLocalAuthAvailable()) {
				resetPasswordSignIn();
				showToast(Toasts.info(`Password sign-in is disabled on ${offer.profile.name}`));
				return;
			}
			if (useConnectionProfileStore.getState().profile(state.serverURL)?.id !== offer.profile.id) {
				resetPasswordSignIn();
				return;
			}
			const pending = {
				serverURL: offer.profile.serverURL,
				username: offer.credential.username,
				password: offer.credential.password
			};
			pendingPasswordCredentialChange.current = pending;
			await performPasswordSignIn(pending);
			if (savedSignInAttemptID.current !== attemptID) return;
			savedSignInAttemptID.current = undefined;
			setIsUsingSavedSignIn(false);
		})();
	};

	const clearFocus = useEffectEvent(() => focus(null));

	useEffect(() => {
		if (!shouldShowPasswordFields) clearFocus();
	}, [shouldShowPasswordFields]);

	const clearSavedSignIn = useEffectEvent(() => {
		setSavedSignInOffer(undefined);
		assignFields({ username: '', password: '' });
		setIsUsingSavedSignIn(false);
		savedSignInAttemptID.current = undefined;
	});

	useEffect(() => {
		if (isLocalAuthAvailable) return;
		clearSavedSignIn();
	}, [isLocalAuthAvailable]);

	const previousCredentialIDs = useRef(credentialProfileIDs);
	const offerNewlySavedCredential = useEffectEvent(
		(previous: ReadonlySet<string>, ids: ReadonlySet<string>) => {
			const { username: u, password: p } = latest.current;
			if (isSetupMode || isLaunchSplashPresented || u || p) return;
			const profile = useConnectionProfileStore
				.getState()
				.profile(useClientManager.getState().serverURL);
			if (!profile || previous.has(profile.id) || !ids.has(profile.id)) return;
			offerSavedCredential(profile);
		}
	);
	useEffect(() => {
		const previous = previousCredentialIDs.current;
		previousCredentialIDs.current = credentialProfileIDs;
		offerNewlySavedCredential(previous, credentialProfileIDs);
	}, [credentialProfileIDs]);

	useEffect(() => {
		if (isSetupMode || !manager.serverURL) return;
		void useClientManager.getState().refreshLoginCapabilities();
	}, [isSetupMode, manager.serverURL, manager.clientGeneration]);

	const launchFocusTask = useEffectEvent(() => () => {
		const state = useClientManager.getState();
		if (state.isStartingDemo) return;
		let offered = false;
		if (!isSetupMode) {
			const profile = useConnectionProfileStore.getState().profile(state.serverURL);
			offerSavedCredential(profile);
			offered =
				profile !== undefined && useConnectionProfileStore.getState().hasSavedCredential(profile);
		}
		if (offered) {
			focus(null);
			return;
		}
		if (isSetupMode) focus('serverURL');
		else if (state.pendingMFAChallenge) focus('mfaCode');
		else if (state.isLocalAuthAvailable() && (!state.isOIDCAvailable() || showsPasswordForm))
			focus('username');
	});

	useEffect(() => {
		if (isLaunchSplashPresented) {
			clearFocus();
			return;
		}
		const timer = setTimeout(launchFocusTask(), 350);
		return () => clearTimeout(timer);
	}, [isLaunchSplashPresented]);

	const mfaTransactionID = challenge?.transactionId;
	const focusesMFACode = challenge !== undefined && !offersMFAPasskey;
	const focusMFACode = useEffectEvent(() => focus('mfaCode'));
	useEffect(() => {
		if (!focusesMFACode) return;
		const timer = setTimeout(() => focusMFACode(), 350);
		return () => clearTimeout(timer);
	}, [focusesMFACode, mfaTransactionID, usesTOTP]);

	const connectToServer = () => {
		focus(null);
		useClientManager.getState().configure(serverURL);
		const state = useClientManager.getState();
		if (state.errorMessage !== undefined) return;
		assignFields({ serverURL: state.serverURL });
		try {
			const profile = useConnectionProfileStore.getState().saveConnectedServer(state.serverURL);
			offerSavedCredential(profile);
		} catch {
			resetPasswordSignIn();
			showToast(Toasts.info("Connected server wasn't saved as a profile"));
		}
		setShowSetup(false);
	};

	const connect = (profile: ConnectionProfile) => {
		focus(null);
		resetPasswordSignIn();
		assignFields({ serverURL: profile.serverURL });
		useClientManager.getState().configure(profile.serverURL);
		if (useClientManager.getState().errorMessage !== undefined) return;
		setShowSetup(false);
		setTimeout(() => {
			const current = useConnectionProfileStore
				.getState()
				.profile(useClientManager.getState().serverURL);
			if (current?.id === profile.id) offerSavedCredential(profile);
		}, 350);
	};

	const signIn = () => {
		if (!username || !password || isUsingSavedSignIn) return;
		const state = useClientManager.getState();
		if (state.isLoading || !state.isLocalAuthAvailable()) return;
		focus(null);
		const pending = { serverURL: manager.serverURL, username, password };
		pendingPasswordCredentialChange.current = pending;
		void performPasswordSignIn(pending);
	};

	const finishMFA = async (complete: () => Promise<void>) => {
		focus(null);
		const pending = pendingPasswordCredentialChange.current;
		await complete();
		if (pending && useClientManager.getState().authState === 'authenticated') {
			pendingPasswordCredentialChange.current = undefined;
			savePasswordSignIn(pending);
		}
	};

	const secondaryDisabled =
		manager.isLoading || manager.isOIDCSigningIn || manager.isPasskeySigningIn;

	return {
		mode,
		brandColor,
		serverURL,
		username,
		password,
		mfaCode,
		setServerURL,
		setUsername,
		setPassword,
		setMFACode,
		fieldsRevision,
		focusedField,
		isSetupMode,
		isLoading: manager.isLoading,
		isStartingDemo: manager.isStartingDemo,
		isOIDCSigningIn: manager.isOIDCSigningIn,
		isPasskeySigningIn: manager.isPasskeySigningIn,
		isUsingSavedSignIn,
		errorMessage:
			showsProxyNotice && manager.errorMessage === proxyAuthenticationMessage
				? undefined
				: manager.errorMessage,
		proxyNotice: showsProxyNotice
			? currentServerHasHeaders
				? "An access proxy is still blocking this server. Check the profile's custom headers."
				: 'An access proxy is blocking this server. Add its headers to connect.'
			: undefined,
		customHeadersActionTitle: currentServerHasHeaders
			? 'Edit Custom Headers'
			: 'Add Custom Headers',
		openCustomHeaders: () => {
			focus(null);
			try {
				const profile = useConnectionProfileStore
					.getState()
					.saveConnectedServer(useClientManager.getState().serverURL);
				router.push({
					pathname: '/connection-profile-editor',
					params: { id: profile.id, suggested: profile.serverURL, headers: '1' }
				} as never);
			} catch (error) {
				showToast(Toasts.error(errorText(error)));
			}
		},
		demoExpiredMessage: manager.demoExpiredMessage,
		pendingMFAChallenge: challenge,
		offersMFAPasskey,
		offersTOTP,
		usesTOTP,
		mfaCodeDisabled: enteredMFACode === undefined || secondaryDisabled,
		isLocalAuthAvailable,
		isOIDCAvailable,
		showsPasswordForm,
		shouldShowPasswordFields,
		providerDisplayName: manager.loginCapabilities?.oidcProviderName || 'OIDC',
		headerSubtitle: manager.isStartingDemo
			? 'Setting things up for you…'
			: isSetupMode
				? 'Connect to your Arcane server'
				: challenge
					? mfaSubtitle(offersMFAPasskey, usesTOTP)
					: 'Sign in to continue',
		showsServerChip: !isSetupMode && !manager.isStartingDemo && !manager.pendingMFAChallenge,
		showsDemoBanner: !manager.pendingMFAChallenge,
		serverDisplayName: hostAndPort(manager.serverURL) ?? manager.serverURL,
		secondaryDisabled,
		savedSignInOffer,
		savedSignInPrompt: ConnectionProfileCopy.savedSignInPrompt,

		bindFocus: (impl: (field: LoginField | null) => void) => {
			focusImpl.current = impl;
		},
		setFocused: (field: LoginField, focused: boolean) => {
			setFocusedField((current) => (focused ? field : current === field ? null : current));
		},
		focus,
		dismissKeyboard: () => focus(null),
		showServerSetup: () => {
			focus(null);
			setShowSetup(true);
		},
		cancelServerSetup: () => {
			focus(null);
			assignFields({ serverURL: manager.serverURL });
			setShowSetup(false);
		},
		revealPasswordForm: () => {
			if (!useClientManager.getState().isLocalAuthAvailable()) return;
			focus(null);
			setShowsPasswordForm(true);
			setTimeout(() => {
				const { username: u, password: p } = latest.current;
				focus(!u ? 'username' : !p ? 'password' : null);
			}, 200);
		},
		dismissDemoExpiredMessage: () => useClientManager.getState().dismissDemoExpiredMessage(),
		openConnectionProfiles: () => {
			focus(null);
			useConnectionProfileSelection.getState().begin(connect);
			router.push({
				pathname: '/connection-profiles',
				params: { select: '1', suggested: serverURL }
			} as never);
		},
		connectToServer,
		signIn,
		signInWithOIDC: () => {
			focus(null);
			pendingPasswordCredentialChange.current = undefined;
			void useClientManager.getState().loginWithOIDC();
		},
		signInWithPasskey: () => {
			focus(null);
			pendingPasswordCredentialChange.current = undefined;
			void useClientManager.getState().loginWithPasskey();
		},
		completeMFAWithPasskey: () =>
			void finishMFA(() => useClientManager.getState().completePendingMFAWithPasskey()),
		completeMFAWithCode: () => {
			const { isLoading, completePendingMFAWithTOTP, completePendingMFAWithRecoveryCode } =
				useClientManager.getState();
			if (enteredMFACode === undefined || isLoading) return;
			void finishMFA(() =>
				usesTOTP
					? completePendingMFAWithTOTP(enteredMFACode)
					: completePendingMFAWithRecoveryCode(enteredMFACode)
			);
		},
		switchMFACode: () => {
			focus(null);
			assignFields({ mfaCode: '' });
			useClientManager.getState().setErrorMessage(undefined);
			setRecoveryTransactionID(usesTOTP ? challenge?.transactionId : undefined);
		},
		backToSignIn: () => {
			focus(null);
			assignFields({ mfaCode: '' });
			pendingPasswordCredentialChange.current = undefined;
			useClientManager.getState().cancelPendingMFA();
		},
		startDemo: () => {
			focus(null);
			void useClientManager.getState().startDemo();
		},
		acceptSavedSignIn: () => {
			if (savedSignInOffer) applySavedSignIn(savedSignInOffer);
		},
		declineSavedSignIn: () => setSavedSignInOffer(undefined)
	};
}

export type LoginModel = ReturnType<typeof useLoginModel>;
