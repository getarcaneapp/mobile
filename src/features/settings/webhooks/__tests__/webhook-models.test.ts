import { describe, expect, it } from 'vite-plus/test';

import type { Webhook } from '@/sdk/models/webhook/Webhook';

import {
	canEditWebhookTargets,
	supportsWebhookTargets,
	toggleTarget,
	webhookOwner,
	webhookTargetIDs,
	webhookTargetsBody,
	webhookTargetSummary,
	webhookTargetsUpdateBody,
	webhookTargetType,
	withMissingTargets
} from '../webhook-models';

function webhook(overrides: Partial<Webhook> = {}): Webhook {
	return {
		id: 'w1',
		name: 'Deploy',
		tokenPrefix: 'wh_',
		targetType: 'project',
		actionType: 'redeploy',
		targetId: 'p1',
		targetName: 'web',
		environmentId: '0',
		enabled: true,
		createdAt: '2026-01-01T00:00:00Z',
		...overrides
	};
}

describe('webhook targets', () => {
	it('detects target support from the list response', () => {
		expect(supportsWebhookTargets([webhook()])).toBe(false);
		expect(supportsWebhookTargets([])).toBe(false);
		expect(supportsWebhookTargets([webhook({ resourceIds: null })])).toBe(true);
		expect(supportsWebhookTargets([webhook({ targetMode: 'selected' })])).toBe(true);
	});

	it('reads selected IDs from resourceIds or the single target', () => {
		expect(webhookTargetIDs(webhook({ resourceIds: ['p1', 'p2'], targetId: '' }))).toEqual([
			'p1',
			'p2'
		]);
		expect(webhookTargetIDs(webhook({ resourceIds: null }))).toEqual(['p1']);
		expect(webhookTargetIDs(webhook({ targetType: 'updater', targetId: '' }))).toEqual([]);
	});

	it('summarizes targets', () => {
		expect(webhookTargetSummary(webhook())).toBe('web');
		expect(webhookTargetSummary(webhook({ resourceIds: ['a', 'b', 'c'], targetId: '' }))).toBe(
			'3 Projects'
		);
		expect(
			webhookTargetSummary(webhook({ targetType: 'gitops', resourceIds: ['a', 'b'], targetId: '' }))
		).toBe('2 GitOps Syncs');
		expect(webhookTargetSummary(webhook({ targetMode: 'all', targetId: '' }))).toBe('All Projects');
		expect(webhookTargetSummary(webhook({ targetName: undefined }))).toBe('p1');
	});

	it('keeps single targets compatible with older servers', () => {
		expect(webhookTargetsBody(['p1'], true)).toEqual({ targetId: 'p1' });
		expect(webhookTargetsBody(['p1', 'p2'], false)).toEqual({ targetId: 'p1' });
		expect(webhookTargetsBody(['p1', 'p2'], true)).toEqual({
			targetId: '',
			targetMode: 'selected',
			resourceIds: ['p1', 'p2']
		});
		expect(webhookTargetsUpdateBody(['p1'])).toEqual({
			targetMode: 'selected',
			resourceIds: ['p1']
		});
	});

	it('only edits project and GitOps targets on supporting servers', () => {
		expect(canEditWebhookTargets(webhook(), true)).toBe(true);
		expect(canEditWebhookTargets(webhook(), false)).toBe(false);
		expect(canEditWebhookTargets(webhook({ targetType: 'container' }), true)).toBe(false);
		expect(canEditWebhookTargets(webhook({ targetMode: 'all' }), true)).toBe(false);
		expect(canEditWebhookTargets(webhook({ targetMode: 'repository' }), true)).toBe(false);
	});

	it('toggles and keeps unknown selected targets', () => {
		expect(toggleTarget(['a'], 'b')).toEqual(['a', 'b']);
		expect(toggleTarget(['a', 'b'], 'a')).toEqual(['b']);
		expect(withMissingTargets([{ label: 'A', value: 'a' }], ['a', 'x'])).toEqual([
			{ label: 'A', value: 'a' },
			{ label: 'x', value: 'x' }
		]);
	});

	it('describes the owner when returned', () => {
		expect(webhookOwner(webhook())).toBeUndefined();
		expect(webhookOwner(webhook({ userId: 'u1', username: 'kyle' }))).toBe('User: kyle');
		expect(webhookOwner(webhook({ userId: 'u1', apiKeyId: 'k1' }))).toBe('API Key: k1');
	});
});

describe('webhookTargetType', () => {
	it('accepts known target types only', () => {
		expect(webhookTargetType('gitops')).toBe('gitops');
		expect(webhookTargetType('future-type')).toBeUndefined();
		expect(webhookTargetType(undefined)).toBeUndefined();
	});
});
