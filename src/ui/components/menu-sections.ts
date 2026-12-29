export type MenuSectionItem = { section?: number };

export function menuSections<T extends MenuSectionItem>(items: readonly T[]): T[][] {
	const sections: T[][] = [];
	for (const item of items) {
		const current = sections.at(-1);
		if (current && current[0]?.section === item.section) current.push(item);
		else sections.push([item]);
	}
	return sections;
}

export function inlineMenuSections<T extends MenuSectionItem, Action>(
	items: readonly T[],
	toAction: (item: T) => Action
): (Action | { id: string; title: string; displayInline: true; subactions: Action[] })[] {
	const sections = menuSections(items);
	if (sections.length < 2) return items.map(toAction);
	return sections.map((section, index) => ({
		id: `section-${index}`,
		title: '',
		displayInline: true,
		subactions: section.map(toAction)
	}));
}
