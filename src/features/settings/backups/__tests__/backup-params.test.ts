import { describe, expect, it } from 'vite-plus/test';

import { decodeBackupHistoryEntry, decodeS3Destination } from '../backup-params';

const entry = {
	id: 'b1',
	size: 10,
	createdAt: '2026-01-01T00:00:00Z',
	status: 'success',
	trigger: 'manual',
	destination: 'local',
	type: 'system',
	resourceType: 'system',
	resourceName: 'Arcane'
};
const destination = {
	id: 's1',
	name: 'Main',
	bucket: 'backups',
	region: 'us-east-1',
	accessKeyId: 'key',
	useSsl: true,
	forcePathStyle: false,
	secretConfigured: true,
	createdAt: '2026-01-01T00:00:00Z'
};

describe('backup route params', () => {
	it('decodes complete values', () => {
		expect(decodeBackupHistoryEntry(JSON.stringify(entry))).toEqual(entry);
		expect(decodeS3Destination(JSON.stringify(destination))).toEqual(destination);
	});

	it.each([undefined, '', 'not json', 'null', '[]', '{}', '{"id":"b1"}'])('rejects %s', (value) => {
		expect(decodeBackupHistoryEntry(value)).toBeUndefined();
		expect(decodeS3Destination(value)).toBeUndefined();
	});
});
