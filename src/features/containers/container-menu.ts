import type { SFSymbol } from 'sf-symbols-typescript';

import { containerIsRunning } from './container-model';
import type { ContainerItem, ContainersListModel } from './use-containers-list';

const containerMenuLayout = [
	['pin', 'logs', 'terminal', 'attach'],
	['start', 'stop', 'restart', 'pause', 'kill'],
	['update', 'redeploy', 'edit'],
	['inspect', 'download-logs', 'commit'],
	['delete']
] as const;

export type ContainerMenuActionID = (typeof containerMenuLayout)[number][number];

export function orderedContainerMenu<T extends { id: ContainerMenuActionID }>(
	items: readonly T[]
): (T & { section: number })[] {
	return containerMenuLayout.flatMap((ids, section) =>
		ids.flatMap((id) =>
			items.filter((item) => item.id === id).map((item) => ({ ...item, section }))
		)
	);
}

export type ContainerRowMenuItem = {
	id: ContainerMenuActionID;
	title: string;
	systemImage: SFSymbol;
	destructive?: boolean;
	section: number;
	onPress: () => void;
};

type ContainerRowMenuModel = Pick<
	ContainersListModel,
	| 'pinnedIDs'
	| 'togglePin'
	| 'canUpdate'
	| 'updateContainer'
	| 'openLogs'
	| 'openTerminal'
	| 'startContainer'
	| 'stopContainer'
	| 'restartContainer'
	| 'canKill'
	| 'requestKill'
	| 'requestRemove'
>;

export function containerRowMenu(
	model: ContainerRowMenuModel,
	item: ContainerItem
): ContainerRowMenuItem[] {
	const isPinned = model.pinnedIDs.has(item.id);
	const items: Omit<ContainerRowMenuItem, 'section'>[] = [
		{
			id: 'pin',
			title: isPinned ? 'Unpin' : 'Pin',
			systemImage: isPinned ? 'pin.slash.fill' : 'pin.fill',
			onPress: () => model.togglePin(item)
		},
		{
			id: 'logs',
			title: 'Logs',
			systemImage: 'text.alignleft',
			onPress: () => model.openLogs(item)
		}
	];
	if (model.canUpdate(item))
		items.push({
			id: 'update',
			title: 'Update',
			systemImage: 'arrow.up.circle.fill',
			onPress: () => model.updateContainer(item)
		});
	if (containerIsRunning(item.value)) {
		items.push(
			{
				id: 'terminal',
				title: 'Terminal',
				systemImage: 'terminal',
				onPress: () => model.openTerminal(item)
			},
			{
				id: 'stop',
				title: 'Stop',
				systemImage: 'stop.fill',
				destructive: true,
				onPress: () => model.stopContainer(item)
			},
			{
				id: 'restart',
				title: 'Restart',
				systemImage: 'arrow.clockwise',
				onPress: () => model.restartContainer(item)
			}
		);
		if (model.canKill(item))
			items.push({
				id: 'kill',
				title: 'Kill',
				systemImage: 'bolt.fill',
				destructive: true,
				onPress: () => model.requestKill(item)
			});
	} else {
		items.push(
			{
				id: 'start',
				title: 'Start',
				systemImage: 'play.fill',
				onPress: () => model.startContainer(item)
			},
			{
				id: 'delete',
				title: 'Remove',
				systemImage: 'trash',
				destructive: true,
				onPress: () => model.requestRemove(item)
			}
		);
	}
	return orderedContainerMenu(items);
}
