import assert from 'node:assert/strict';
import { afterEach, describe, it, vi } from 'vite-plus/test';

vi.mock('@/ui/components/code-editor', () => ({}));

import { syncComposeSession, useComposeSessionStore } from '../compose-session';

const id = 'create-compose';
const session = () => useComposeSessionStore.getState().sessions[id];

describe('compose session error', () => {
	afterEach(() => useComposeSessionStore.getState().remove(id));

	it('survives edits and re-registration', () => {
		const error = { message: 'Invalid YAML at line 6, column 1.', attempt: 1 };
		syncComposeSession(id, 'a', () => {});
		useComposeSessionStore.getState().setError(id, error);
		syncComposeSession(id, 'ab', () => {});
		assert.equal(session()?.text, 'ab');
		assert.equal(session()?.error, error);
	});

	it('skips unchanged errors and unknown sessions', () => {
		const error = { message: undefined, attempt: 1 };
		useComposeSessionStore.getState().setError(id, error);
		assert.equal(session(), undefined);
		syncComposeSession(id, 'a', () => {});
		useComposeSessionStore.getState().setError(id, error);
		const before = useComposeSessionStore.getState();
		useComposeSessionStore.getState().setError(id, error);
		assert.equal(useComposeSessionStore.getState(), before);
	});
});
