import type { ArcaneClient } from '@/sdk/client/ArcaneClient';

export async function discoverProjectBackups(
	client: ArcaneClient,
	s3DestinationId: string,
	enabled: boolean
): Promise<number> {
	if (!enabled) return 0;
	try {
		const result = await client.projectBackups.discover({
			request: { destination: 's3', s3DestinationId }
		});
		return result.count;
	} catch {
		return 0;
	}
}

export function discoveredBackupsMessage(systemCount: number, projectCount: number): string {
	const system = `Found ${systemCount} ${systemCount === 1 ? 'backup' : 'backups'}`;
	if (projectCount === 0) return system;
	return `${system} and ${projectCount} project ${projectCount === 1 ? 'backup' : 'backups'}`;
}
