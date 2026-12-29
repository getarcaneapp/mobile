import { formatDate } from '@/core/date-formatting';
import { parseArcaneDate } from '@/sdk/models/base/date';
import type { FederatedCredential } from '@/sdk/models/federated/FederatedCredential';

import { detailRow, type DetailSection } from '../shared/detail-rows.types';

const formatted = (value: string) => {
	const date = parseArcaneDate(value);
	return date ? formatDate(date, 'numeric', 'shortened') : value;
};

export function federatedCredentialSections(credential: FederatedCredential): DetailSection[] {
	return [
		{
			title: 'Credential',
			rows: [
				detailRow('Status', credential.enabled ? 'Enabled' : 'Disabled'),
				...(credential.description
					? [detailRow('Description', credential.description, 'text')]
					: [])
			]
		},
		{
			title: 'Trust rule',
			rows: [
				detailRow('Issuer', credential.issuerUrl, 'code'),
				detailRow('Audiences', credential.audiences.join('\n'), 'code'),
				detailRow('Subject claim', credential.subjectClaim),
				detailRow('Match', credential.subjectMatch, 'code'),
				detailRow('Match type', credential.matchType === 'glob' ? 'Glob' : 'Exact')
			]
		},
		{
			title: 'Access',
			rows: [
				detailRow('Role', credential.roleName ?? credential.roleId),
				detailRow('Agent', credential.environmentName ?? credential.environmentId ?? 'Global'),
				detailRow('Service user', credential.serviceUsername ?? credential.identityUserId),
				detailRow('Token lifetime', `${credential.tokenTtlSeconds} seconds`),
				...(credential.lastUsedAt
					? [detailRow('Last used', formatted(credential.lastUsedAt))]
					: []),
				...(credential.expiresAt ? [detailRow('Expires', formatted(credential.expiresAt))] : [])
			]
		}
	];
}
