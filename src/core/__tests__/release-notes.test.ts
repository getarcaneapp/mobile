import { expect, it } from 'vite-plus/test';
import { releaseNoteCategories, releaseNotes, releaseTargetLabels } from '../../release-notes';

it('badges every bullet in the latest release with its supported Arcane versions', () => {
	const [latest] = releaseNotes;
	expect(latest).toBeDefined();
	for (const { key } of releaseNoteCategories) {
		for (const bullet of latest![key] ?? []) {
			expect(Object.keys(releaseTargetLabels), bullet.text).toContain(bullet.appliesTo);
		}
	}
});
