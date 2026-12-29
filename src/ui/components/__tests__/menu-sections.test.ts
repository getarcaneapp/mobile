import { describe, expect, it } from 'vite-plus/test';

import { inlineMenuSections } from '../menu-sections';

type Item = { id: string; section?: number };

const toAction = ({ id }: Item) => ({ id });

describe('menu sections', () => {
	it('leaves menus without sections flat', () => {
		const items: Item[] = [{ id: 'a' }, { id: 'b' }];
		expect(inlineMenuSections(items, toAction)).toEqual([{ id: 'a' }, { id: 'b' }]);
		expect(inlineMenuSections([], toAction)).toEqual([]);
	});

	it('wraps each section in an inline group', () => {
		const items: Item[] = [
			{ id: 'a', section: 0 },
			{ id: 'b', section: 0 },
			{ id: 'c', section: 4 }
		];
		expect(inlineMenuSections(items, toAction)).toEqual([
			{
				id: 'section-0',
				title: '',
				displayInline: true,
				subactions: [{ id: 'a' }, { id: 'b' }]
			},
			{ id: 'section-1', title: '', displayInline: true, subactions: [{ id: 'c' }] }
		]);
	});
});
