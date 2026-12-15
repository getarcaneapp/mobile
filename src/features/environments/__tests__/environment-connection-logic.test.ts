import { describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({
	systemColors: new Proxy({}, { get: (_target, key) => String(key) })
}));

import { Environment } from '@/sdk/models/environment/EnvironmentModel';

import { connectionPresentation } from '../environment-connection-logic';

const agent = (connected: boolean) =>
	Environment.make({
		id: 'agent-1',
		name: 'edge',
		apiUrl: 'https://agent.example.com',
		status: connected ? 'online' : 'offline',
		isEdge: true,
		connected,
		edgeTransport: 'grpc',
		agentTunnelStats: { dedicatedListenerPort: '3553' }
	});

describe('environment connection', () => {
	it('shows the dedicated agent listener on a live tunnel', () => {
		const p = connectionPresentation({
			environment: agent(true),
			details: undefined,
			managerURL: 'https://arcane.example.com'
		});
		expect(p.listener).toBe('Listener :3553');
		expect(p.transportCaption).toBe('gRPC · Listener :3553');
		expect(p.accessibilityLabel).toContain('Listener :3553');
	});

	it('hides the listener when the agent is disconnected', () => {
		const p = connectionPresentation({
			environment: agent(false),
			details: undefined,
			managerURL: 'https://arcane.example.com'
		});
		expect(p.listener).toBeUndefined();
		expect(p.transportCaption).toBe('gRPC');
	});
});
