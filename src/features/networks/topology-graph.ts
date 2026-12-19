import { localizedStandardCompare } from '@/core/list-sort-order';
import type { NetworkTopology, TopologyEdge, TopologyNode } from '@/sdk/models/network/Topology';

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

export type TopologyConnection = {
	id: string;
	otherNode: TopologyNode;
	ipv4Address?: string;
	ipv6Address?: string;
};

export const connectionHasNoAddress = (c: TopologyConnection) => !c.ipv4Address && !c.ipv6Address;

const outerPadding = 16;
const groupWidth = 340;
const childIndent = 28;
const railInset = 13;
const networkHeight = 68;
const containerHeight = 104;
const linkHeight = 52;
const rowGap = 12;
const groupGap = 28;

const lessThan = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function nodeSort(left: TopologyNode, right: TopologyNode) {
	const comparison = localizedStandardCompare(left.name, right.name);
	if (comparison !== 0) return comparison;
	return lessThan(left.id, right.id);
}

function indexTopology(topology: NetworkTopology, selected?: TopologyNode) {
	const nodes = new Map<string, TopologyNode>();
	for (const node of topology.nodes) if (!nodes.has(node.id)) nodes.set(node.id, node);
	const connectionsByNode = new Map<string, TopologyConnection[]>();
	function connect(node: TopologyNode, otherNode: TopologyNode, edge: TopologyEdge) {
		if (selected && (node.id !== selected.id || node.type !== selected.type)) return;
		let connections = connectionsByNode.get(node.id);
		if (!connections) {
			connections = [];
			connectionsByNode.set(node.id, connections);
		}
		connections.push({
			id: `${edge.id}#${connections.length}`,
			otherNode,
			ipv4Address: edge.ipv4Address,
			ipv6Address: edge.ipv6Address
		});
	}

	const seen = new Set<string>();
	for (const edge of topology.edges) {
		if (seen.has(edge.id)) continue;
		seen.add(edge.id);
		const network = nodes.get(edge.source);
		const container = nodes.get(edge.target);
		if (network?.type !== 'network' || container?.type !== 'container') continue;
		connect(network, container, edge);
		connect(container, network, edge);
	}
	for (const connections of connectionsByNode.values()) {
		connections.sort((a, b) => {
			const comparison = localizedStandardCompare(a.otherNode.name, b.otherNode.name);
			if (comparison !== 0) return comparison;
			return lessThan(a.id, b.id);
		});
	}
	return { nodes, connectionsByNode };
}

export type Frame = { x: number; y: number; width: number; height: number };

export type TopologyPlacementKind = 'network' | 'container' | 'link';

export type TopologyPlacement = {
	key: string;
	kind: TopologyPlacementKind;
	node: TopologyNode;
	frame: Frame;
	connections: TopologyConnection[];
	memberCount: number;
};

export type TopologyRail = { x: number; top: number; childLeft: number; stops: number[] };

export type TopologyGraphLayout = {
	placements: TopologyPlacement[];
	rails: TopologyRail[];
	contentSize: Size;
};

export function makeTopologyLayout(topology: NetworkTopology): TopologyGraphLayout {
	const { nodes, connectionsByNode } = indexTopology(topology);
	const uniqueNodes = [...nodes.values()];
	const networks = uniqueNodes.filter((n) => n.type === 'network').sort(nodeSort);
	const containers = uniqueNodes.filter((n) => n.type === 'container').sort(nodeSort);
	const networkOrder = new Map(networks.map((n, i) => [n.id, i]));

	const primaryNetwork = new Map<string, string>();
	const isolated: TopologyNode[] = [];
	for (const container of containers) {
		let primary: { id: string; order: number } | undefined;
		for (const connection of connectionsByNode.get(container.id) ?? []) {
			const order = networkOrder.get(connection.otherNode.id);
			if (order === undefined) continue;
			if (!primary || order < primary.order) primary = { id: connection.otherNode.id, order };
		}
		if (primary) primaryNetwork.set(container.id, primary.id);
		else isolated.push(container);
	}

	const placements: TopologyPlacement[] = [];
	const rails: TopologyRail[] = [];
	const childLeft = outerPadding + childIndent;
	const childWidth = groupWidth - childIndent;
	let top = outerPadding;

	for (const network of networks) {
		const members = connectionsByNode.get(network.id) ?? [];
		placements.push({
			key: network.id,
			kind: 'network',
			node: network,
			frame: { x: outerPadding, y: top, width: groupWidth, height: networkHeight },
			connections: members,
			memberCount: members.length
		});
		const railTop = top + networkHeight;
		top = railTop;
		const stops: number[] = [];
		const seen = new Set<string>();
		const ordered = [
			...members.filter((m) => primaryNetwork.get(m.otherNode.id) === network.id),
			...members.filter((m) => primaryNetwork.get(m.otherNode.id) !== network.id)
		];
		for (const member of ordered) {
			const container = member.otherNode;
			if (seen.has(container.id)) continue;
			seen.add(container.id);
			const isPrimary = primaryNetwork.get(container.id) === network.id;
			const height = isPrimary ? containerHeight : linkHeight;
			top += rowGap;
			placements.push({
				key: `${network.id}>${container.id}`,
				kind: isPrimary ? 'container' : 'link',
				node: container,
				frame: { x: childLeft, y: top, width: childWidth, height },
				connections: isPrimary ? (connectionsByNode.get(container.id) ?? []) : [member],
				memberCount: (connectionsByNode.get(container.id) ?? []).length
			});
			stops.push(top + height / 2);
			top += height;
		}
		if (stops.length > 0)
			rails.push({ x: outerPadding + railInset, top: railTop, childLeft, stops });
		top += groupGap;
	}
	for (const container of isolated) {
		placements.push({
			key: container.id,
			kind: 'container',
			node: container,
			frame: { x: outerPadding, y: top, width: groupWidth, height: containerHeight },
			connections: [],
			memberCount: 0
		});
		top += containerHeight + rowGap;
	}

	return {
		placements,
		rails,
		contentSize: {
			width: outerPadding * 2 + groupWidth,
			height: Math.max(top - (isolated.length > 0 ? rowGap : groupGap), 0) + outerPadding
		}
	};
}

export function topologyConnections(
	node: TopologyNode,
	topology: NetworkTopology
): TopologyConnection[] {
	return indexTopology(topology, node).connectionsByNode.get(node.id) ?? [];
}

export const TopologyScale = { minimum: 0.35, maximum: 1.75 };

export const clampScale = (value: number) =>
	Math.min(Math.max(value, TopologyScale.minimum), TopologyScale.maximum);

export function fitScale(viewport: Size, content: Size) {
	return clampScale(
		Math.min((viewport.width - 32) / content.width, (viewport.height - 32) / content.height, 1)
	);
}

export function widthFitScale(viewport: Size, content: Size) {
	return clampScale(Math.min(viewport.width / content.width, 1.15));
}
