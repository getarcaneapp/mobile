import { expect, it } from 'vite-plus/test';

import { ContainerSummary } from '@/sdk/models/container/ContainerSummary';

import { resolveVolumeConsumers } from '../volume-consumers';

it('keeps only volume consumers, preferring exact IDs over the first prefix match', () => {
	const containers = ['abcd1', 'abcd2', 'abcd', 'efgh', 'other'].map((id) =>
		ContainerSummary.make({ id, image: '', imageId: '', state: '', status: '' })
	);
	const matches = resolveVolumeConsumers(['abc', 'abcd', 'efgh1', 'abcx', 'missing'], containers);
	expect([...matches]).toEqual([
		['abc', containers[0]],
		['abcd', containers[2]],
		['efgh1', containers[3]]
	]);
});
