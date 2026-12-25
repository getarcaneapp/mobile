import type { TokenPair } from '../auth/TokenStore';
import type { User } from '../models/user/User';

export interface SignInResult {
	user: User;
	tokens: TokenPair;
}

export type SignInErrorKind =
	| 'invalidAuthorizationURL'
	| 'invalidCallbackURL'
	| 'missingCodeOrState'
	| 'providerRejected'
	| 'sessionDidNotStart';

const descriptions: Record<SignInErrorKind, string> = {
	invalidAuthorizationURL: 'Arcane returned an invalid OIDC authorization URL.',
	invalidCallbackURL: 'The identity provider did not return an OIDC callback URL.',
	missingCodeOrState: 'The OIDC callback did not include the required code and state.',
	providerRejected: 'The identity provider rejected the sign-in.',
	sessionDidNotStart: 'The secure sign-in session could not be started.'
};

export class SignInError extends Error {
	readonly kind: SignInErrorKind;

	constructor(kind: SignInErrorKind, detail?: string) {
		super(detail ? `${descriptions[kind]} ${detail}` : descriptions[kind]);
		this.name = `SignInError.${kind}`;
		this.kind = kind;
	}

	get errorDescription(): string {
		return this.message;
	}

	equals(other: SignInError): boolean {
		return this.kind === other.kind;
	}

	static invalidAuthorizationURL(this: void): SignInError {
		return new SignInError('invalidAuthorizationURL');
	}
	static invalidCallbackURL(this: void): SignInError {
		return new SignInError('invalidCallbackURL');
	}
	static missingCodeOrState(this: void): SignInError {
		return new SignInError('missingCodeOrState');
	}
	static providerRejected(this: void, detail: string): SignInError {
		return new SignInError('providerRejected', detail);
	}
	static sessionDidNotStart(this: void): SignInError {
		return new SignInError('sessionDidNotStart');
	}
}
