import type { BackupEntry } from '@/sdk/models/volume/Backup';

export const BackupPageSize = 50;

export function backupRefreshCount(backups: readonly BackupEntry[]) {
	let last = -1;
	backups.forEach((backup, index) => {
		if (backup.status === 'running') last = index;
	});
	if (last < 0) return 0;
	return (Math.floor(last / BackupPageSize) + 1) * BackupPageSize;
}

export function mergeRefreshedBackups(
	existing: readonly BackupEntry[],
	fetched: readonly BackupEntry[],
	requested: number
): BackupEntry[] {
	if (fetched.length < requested) return [...fetched];
	const ids = new Set(fetched.map((backup) => backup.id));
	const lastID = fetched.at(-1)?.id;
	const lastIndex = existing.findIndex((backup) => backup.id === lastID);
	const tailStart = lastIndex < 0 ? requested : lastIndex + 1;
	return [...fetched, ...existing.slice(tailStart).filter((backup) => !ids.has(backup.id))];
}
