import { describe, expect, it } from 'vite-plus/test';

import { environmentFailuresMessage } from '../environment-label.types';

const failure = (id: string, message: string, name?: string) => ({
	id,
	environment: { id, name },
	message
});

describe('environment failures message', () => {
	it('lists agents that share a reason together', () => {
		expect(
			environmentFailuresMessage([
				failure('1', 'Agent is not connected', 'ofkm-cloud'),
				failure('2', 'Agent is not connected', 'palladium')
			])
		).toBe('Unavailable: ofkm-cloud, palladium (Agent is not connected)');
	});

	it('keeps different reasons apart', () => {
		expect(
			environmentFailuresMessage([
				failure('1', 'Agent is not connected', 'ofkm-cloud'),
				failure('2', 'Request timed out', 'palladium')
			])
		).toBe('Unavailable: ofkm-cloud (Agent is not connected), palladium (Request timed out)');
	});

	it('falls back to the agent ID and omits an empty reason', () => {
		expect(environmentFailuresMessage([failure('7', '')])).toBe('Unavailable: 7');
	});
});
