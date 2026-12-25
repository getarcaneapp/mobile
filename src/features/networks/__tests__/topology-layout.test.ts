import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import type { NetworkTopology } from '../../../sdk/models/network/Topology';
import { makeTopologyLayout, topologyConnections } from '../topology-graph';

const topology: NetworkTopology = {
	nodes: [
		{ id: 'n1', name: 'alpha', type: 'network', metadata: {} },
		{ id: 'n2', name: 'beta', type: 'network', metadata: {} },
		{ id: 'c1', name: 'web', type: 'container', metadata: {} },
		{ id: 'c2', name: 'db', type: 'container', metadata: {} },
		{ id: 'c3', name: 'lonely', type: 'container', metadata: {} }
	],
	edges: [
		{ id: 'e1', source: 'n1', target: 'c1', ipv4Address: '10.0.0.2' },
		{ id: 'e2', source: 'n2', target: 'c1', ipv4Address: '10.1.0.2' },
		{ id: 'e3', source: 'n2', target: 'c2' }
	]
};

describe('topology layout', () => {
	const layout = makeTopologyLayout(topology);
	const kinds = layout.placements.map((p) => `${p.kind}:${p.node.name}`);

	it('stacks containers under their networks and links shared ones', () => {
		assert.deepEqual(kinds, [
			'network:alpha',
			'container:web',
			'network:beta',
			'container:db',
			'link:web',
			'container:lonely'
		]);
		assert.equal(layout.rails.length, 2);
		assert.deepEqual(
			layout.placements.find((p) => p.kind === 'link')?.connections.map((c) => c.ipv4Address),
			['10.1.0.2']
		);
	});

	it('numbers valid edges per endpoint before sorting layout and sheet connections', () => {
		const graph = {
			nodes: topology.nodes,
			edges: [
				{ id: 'invalid', source: 'missing', target: 'c1' },
				{ id: 'invalid', source: 'n2', target: 'c1' },
				...topology.edges.slice(1, 2),
				...topology.edges
			]
		};
		const { placements } = makeTopologyLayout(graph);
		for (const [key, ids] of [
			['n2', ['e3#1', 'e2#0']],
			['n1>c1', ['e1#1', 'e2#0']]
		] as const) {
			const placement = placements.find((p) => p.key === key);
			assert.deepEqual(
				placement?.connections.map((c) => c.id),
				ids
			);
			assert.deepEqual(topologyConnections(placement.node, graph), placement.connections);
		}
	});

	it('keeps every card inside the content width without overlap', () => {
		let bottom = 0;
		for (const placement of layout.placements) {
			const { x, y, width, height } = placement.frame;
			assert.ok(x >= 0 && x + width <= layout.contentSize.width);
			assert.ok(y >= bottom);
			bottom = y + height;
		}
		assert.ok(bottom <= layout.contentSize.height);
	});
});
