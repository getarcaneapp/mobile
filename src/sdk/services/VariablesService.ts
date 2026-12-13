import type { RESTService } from '../http/RESTService';
import type { ArcaneRequestOptions } from '../http/requestOptions';
import { decodeArray } from '../models/base/decoding';
import {
	SecretProvider,
	SecretProviderDefinition,
	SecretProviderInput,
	SecretProviderMutationResponse,
	SecretProviderPreset,
	SecretProviderTestResult
} from '../models/variable/SecretProvider';
import {
	CreateGlobalVariableRequest,
	EnvironmentSyncStatus,
	GlobalVariable,
	GlobalVariableMutationResponse,
	UpdateGlobalVariableRequest
} from '../models/variable/Variable';

export class VariablesService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	list(): Promise<GlobalVariable[]> {
		return this.rest.get('variables', { decode: decodeArray(GlobalVariable.decode) });
	}

	create(args: {
		request: CreateGlobalVariableRequest;
		options?: ArcaneRequestOptions;
	}): Promise<GlobalVariableMutationResponse> {
		return this.rest.post('variables', {
			body: CreateGlobalVariableRequest.encode(args.request),
			options: args.options,
			decode: GlobalVariableMutationResponse.decode
		});
	}

	update(args: {
		id: string;
		request: UpdateGlobalVariableRequest;
		options?: ArcaneRequestOptions;
	}): Promise<GlobalVariableMutationResponse> {
		return this.rest.put(`variables/${args.id}`, {
			body: UpdateGlobalVariableRequest.encode(args.request),
			options: args.options,
			decode: GlobalVariableMutationResponse.decode
		});
	}

	delete(args: {
		id: string;
		options?: ArcaneRequestOptions;
	}): Promise<GlobalVariableMutationResponse> {
		return this.rest.delete(`variables/${args.id}`, {
			options: args.options,
			decode: GlobalVariableMutationResponse.decode
		});
	}

	sync(args: { options?: ArcaneRequestOptions } = {}): Promise<EnvironmentSyncStatus[]> {
		return this.rest.post('variables/sync', {
			options: args.options,
			decode: decodeArray(EnvironmentSyncStatus.decode)
		});
	}

	syncStatus(): Promise<EnvironmentSyncStatus[]> {
		return this.rest.get('variables/sync-status', {
			decode: decodeArray(EnvironmentSyncStatus.decode)
		});
	}

	providers(): Promise<SecretProvider[]> {
		return this.rest.get('variables/providers', {
			decode: (raw) => (raw === undefined ? [] : decodeArray(SecretProvider.decode)(raw))
		});
	}

	provider(args: { id: string }): Promise<SecretProvider> {
		return this.rest.get(`variables/providers/${encodeURIComponent(args.id)}`, {
			decode: SecretProvider.decode
		});
	}

	providerPresets(): Promise<SecretProviderPreset[]> {
		return this.rest.get('variables/providers/presets', {
			decode: (raw) => (raw === undefined ? [] : decodeArray(SecretProviderPreset.decode)(raw))
		});
	}

	validateProviderDefinition(args: { definition: string }): Promise<SecretProviderDefinition> {
		return this.rest.post('variables/providers/validate', {
			body: { definition: args.definition },
			decode: SecretProviderDefinition.decode
		});
	}

	createProvider(args: {
		request: SecretProviderInput;
		options?: ArcaneRequestOptions;
	}): Promise<SecretProviderMutationResponse> {
		return this.rest.post('variables/providers', {
			body: SecretProviderInput.encode(args.request),
			options: args.options,
			decode: SecretProviderMutationResponse.decode
		});
	}

	updateProvider(args: {
		id: string;
		request: SecretProviderInput;
		options?: ArcaneRequestOptions;
	}): Promise<SecretProviderMutationResponse> {
		return this.rest.patch(`variables/providers/${encodeURIComponent(args.id)}`, {
			body: SecretProviderInput.encode(args.request),
			options: args.options,
			decode: SecretProviderMutationResponse.decode
		});
	}

	deleteProvider(args: {
		id: string;
		options?: ArcaneRequestOptions;
	}): Promise<SecretProviderMutationResponse> {
		return this.rest.delete(`variables/providers/${encodeURIComponent(args.id)}`, {
			options: args.options,
			decode: SecretProviderMutationResponse.decode
		});
	}

	refreshProvider(args: {
		id: string;
		options?: ArcaneRequestOptions;
	}): Promise<SecretProviderMutationResponse> {
		return this.rest.post(`variables/providers/${encodeURIComponent(args.id)}/refresh`, {
			options: args.options,
			decode: SecretProviderMutationResponse.decode
		});
	}

	testProvider(args: {
		id?: string;
		request: SecretProviderInput;
	}): Promise<SecretProviderTestResult> {
		return this.rest.post('variables/providers/test', {
			body: { ...SecretProviderInput.encode(args.request), id: args.id },
			decode: SecretProviderTestResult.decode
		});
	}
}
