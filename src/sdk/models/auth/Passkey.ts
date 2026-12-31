import type * as API from '@getarcaneapp/types';
import type { JSONValue } from '../../types/json';
import type { WithFields } from '../base/compat';
import type { ISODateString } from '../base/date';

export type PasskeyCredential = Record<string, JSONValue>;

export interface PasskeyChallenge {
	ceremonyId: string;
	transactionId?: string;
	options: Record<string, JSONValue>;
	expiresAt: ISODateString;
}

export type PasskeySummary = API.PasskeySummary;

export type PasskeyCapabilities = API.PasskeyCapabilities;

export type MFAStatus = WithFields<API.MFAStatus, { totpEnabled?: boolean }>;

export interface TOTPEnrollment {
	ceremonyId: string;
	secret: string;
	qrCode: string;
	expiresAt: ISODateString;
}

export type RecoveryCodesResponse = API.RecoveryCodesResponse;

export type StepUpGrant = API.StepUpGrant;

export interface PasskeyFinishRequest {
	ceremonyId: string;
	credential: PasskeyCredential;
	name?: string;
}

export type MobilePasskeyExchangeRequest = API.MobilePasskeyExchangeBody;

export type MFAStartRequest = API.MfaBeginBody;

export interface MFAFinishRequest {
	transactionId: string;
	credential: PasskeyCredential;
}

export type RecoveryCodeRequest = API.RecoveryBody;

export type TOTPCodeRequest = API.RecoveryBody;

export interface TOTPEnrollmentFinishRequest {
	ceremonyId: string;
	code: string;
}

export interface TOTPStepUpRequest {
	code: string;
}

export type RenamePasskeyRequest = API.RenamePasskeyBody;

export type PasswordStepUpRequest = API.PasswordReauthBody;
