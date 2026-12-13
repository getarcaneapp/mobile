import { describe, expect, it } from 'vite-plus/test';

import { discoveredBackupsMessage } from '../project-backup-discovery';

describe('discoveredBackupsMessage', () => {
	it('mentions project backups only when some were found', () => {
		expect(discoveredBackupsMessage(2, 0)).toBe('Found 2 backups');
		expect(discoveredBackupsMessage(1, 1)).toBe('Found 1 backup and 1 project backup');
	});
});
