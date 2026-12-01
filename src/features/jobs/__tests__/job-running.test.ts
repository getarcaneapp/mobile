import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import type { JobStatus } from '@/sdk/models/jobSchedule/JobSchedule';

import { hasActiveRun, isJobRunning, type JobItem } from '../job-model';

vi.mock('@/theme/colors', () => ({
	systemColors: new Proxy({}, { get: (_target, key) => String(key) })
}));
vi.mock('expo-clipboard', () => ({ setStringAsync: async () => true }));
vi.mock('expo-haptics', () => ({ impactAsync: async () => {}, ImpactFeedbackStyle: {} }));
vi.mock('@/stores/client-manager', () => ({ useClientManager: { getState: () => ({}) } }));
vi.mock('@/ui/toast', () => ({ showToast: () => {}, Toasts: {} }));

const job = (status?: string): JobStatus =>
	({
		id: 'auto-update',
		enabled: true,
		currentRun: status === undefined ? undefined : { id: 'run', status }
	}) as unknown as JobStatus;

const item = (value: JobStatus): JobItem => ({ id: value.id, environmentID: '0', value });

describe('job running state', () => {
	it('treats in-flight server runs as running', () => {
		for (const status of ['queued', 'waiting', 'running', 'retrying'])
			assert.equal(hasActiveRun(job(status)), true);
		assert.equal(hasActiveRun(job('succeeded')), false);
		assert.equal(hasActiveRun(job()), false);
	});

	it('combines local and server state', () => {
		assert.equal(isJobRunning(item(job()), new Set(['auto-update'])), true);
		assert.equal(isJobRunning(item(job('running')), new Set()), true);
		assert.equal(isJobRunning(item(job()), new Set()), false);
	});
});
