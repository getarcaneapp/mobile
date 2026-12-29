import { describe, expect, it, vi } from 'vite-plus/test';

import { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import { menuSections } from '@/ui/components/menu-sections';

import {
	containerRowMenu,
	orderedContainerMenu,
	type ContainerMenuActionID
} from '../container-menu';

const model = (options: { canUpdate?: boolean; canKill?: boolean; pinned?: string[] } = {}) => ({
	pinnedIDs: new Set(options.pinned),
	canUpdate: () => options.canUpdate ?? true,
	canKill: () => options.canKill ?? true,
	togglePin: vi.fn(),
	updateContainer: vi.fn(),
	openLogs: vi.fn(),
	openTerminal: vi.fn(),
	startContainer: vi.fn(),
	stopContainer: vi.fn(),
	restartContainer: vi.fn(),
	requestKill: vi.fn(),
	requestRemove: vi.fn()
});

const container = (state: string) => ({
	id: 'web',
	environmentID: '0',
	value: ContainerSummary.make({
		id: 'web',
		names: ['/web'],
		image: 'web:latest',
		imageId: '',
		state,
		status: '',
		command: '',
		created: 0
	} as Parameters<typeof ContainerSummary.make>[0])
});

const titles = (items: ReturnType<typeof containerRowMenu>) =>
	menuSections(items).map((section) => section.map((item) => item.title));

describe('container menus', () => {
	it('groups the detail actions with Kill among the power actions and Delete alone', () => {
		const ids: ContainerMenuActionID[] = [
			'update',
			'restart',
			'pause',
			'redeploy',
			'inspect',
			'download-logs',
			'edit',
			'commit',
			'terminal',
			'attach',
			'kill',
			'delete'
		];
		const menu = orderedContainerMenu(ids.map((id) => ({ id })));
		expect(menuSections(menu).map((section) => section.map((item) => item.id))).toEqual([
			['terminal', 'attach'],
			['restart', 'pause', 'kill'],
			['update', 'redeploy', 'edit'],
			['inspect', 'download-logs', 'commit'],
			['delete']
		]);
	});

	it('uses the same order in the list', () => {
		expect(titles(containerRowMenu(model(), container('running')))).toEqual([
			['Pin', 'Logs', 'Terminal'],
			['Stop', 'Restart', 'Kill'],
			['Update']
		]);
		expect(titles(containerRowMenu(model({ pinned: ['web'] }), container('exited')))).toEqual([
			['Unpin', 'Logs'],
			['Start'],
			['Update'],
			['Remove']
		]);
	});

	it('respects permissions and keeps confirmations', () => {
		const denied = containerRowMenu(
			model({ canUpdate: false, canKill: false }),
			container('running')
		);
		expect(denied.map((item) => item.id)).toEqual(['pin', 'logs', 'terminal', 'stop', 'restart']);

		const actions = model();
		const press = (state: string, id: ContainerMenuActionID) => {
			const action = containerRowMenu(actions, container(state)).find((item) => item.id === id);
			expect(action?.destructive).toBe(true);
			action?.onPress();
		};
		press('running', 'kill');
		press('exited', 'delete');
		expect(actions.requestKill).toHaveBeenCalledTimes(1);
		expect(actions.requestRemove).toHaveBeenCalledTimes(1);
	});
});
