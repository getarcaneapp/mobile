import { D } from '@/sdk/models/base/decoding';
import type { BackupHistoryEntry } from '@/sdk/models/backup/BackupHistoryEntry';
import type { S3Destination } from '@/sdk/models/backup/S3Destination';

function parseRecord(json: string | undefined): unknown {
	if (!json) return undefined;
	try {
		return JSON.parse(json);
	} catch {
		return undefined;
	}
}

const allStrings = (record: Record<string, unknown>, keys: readonly string[]) =>
	keys.every((key) => typeof record[key] === 'string');

const isBackupHistoryEntry = (value: unknown): value is BackupHistoryEntry =>
	D.isRecord(value) &&
	typeof value.size === 'number' &&
	allStrings(value, [
		'id',
		'createdAt',
		'status',
		'trigger',
		'destination',
		'type',
		'resourceType',
		'resourceName'
	]);

const isS3Destination = (value: unknown): value is S3Destination =>
	D.isRecord(value) &&
	typeof value.useSsl === 'boolean' &&
	typeof value.forcePathStyle === 'boolean' &&
	allStrings(value, ['id', 'name', 'bucket', 'region', 'accessKeyId']);

export function decodeBackupHistoryEntry(json: string | undefined): BackupHistoryEntry | undefined {
	const value = parseRecord(json);
	return isBackupHistoryEntry(value) ? value : undefined;
}

export function decodeS3Destination(json: string | undefined): S3Destination | undefined {
	const value = parseRecord(json);
	return isS3Destination(value) ? value : undefined;
}
