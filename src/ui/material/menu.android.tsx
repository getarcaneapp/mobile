import {
	Box,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuPopup,
	SelectableDropdownMenuItem,
	Spacer,
	Text
} from '@expo/ui/jetpack-compose';
import {
	background,
	clip,
	height,
	padding,
	Shapes,
	size,
	verticalScroll
} from '@expo/ui/jetpack-compose/modifiers';
import { Fragment } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { systemColors } from '@/theme/colors';
import { Host } from '@/ui/host';

export type MaterialMenuItem = {
	id: string;
	title: string;
	selected?: boolean;
	dotColor?: string;
	destructive?: boolean;
	disabled?: boolean;
	onPress: () => void;
};

type ShapePosition = { index: number; count: number };

function MenuItem({
	item,
	position,
	onDismiss
}: {
	item: MaterialMenuItem;
	position: ShapePosition;
	onDismiss: () => void;
}) {
	const onClick = () => {
		onDismiss();
		item.onPress();
	};
	if (item.selected === undefined) {
		return (
			<DropdownMenuItem
				modifiers={[padding(4, 0, 4, 0), clip(Shapes.RoundedCorner(12))]}
				enabled={!item.disabled}
				elementColors={item.destructive ? { textColor: systemColors.red } : {}}
				onClick={onClick}
			>
				<DropdownMenuItem.Text>
					<Text>{item.title}</Text>
				</DropdownMenuItem.Text>
			</DropdownMenuItem>
		);
	}
	return (
		<SelectableDropdownMenuItem
			shapes={position}
			selected={item.selected}
			enabled={!item.disabled}
			onClick={onClick}
		>
			{item.dotColor ? (
				<SelectableDropdownMenuItem.LeadingIcon>
					<Box modifiers={[size(12, 12), clip(Shapes.Circle), background(item.dotColor)]} />
				</SelectableDropdownMenuItem.LeadingIcon>
			) : null}
			<SelectableDropdownMenuItem.Text>
				<Text>{item.title}</Text>
			</SelectableDropdownMenuItem.Text>
		</SelectableDropdownMenuItem>
	);
}

export function MaterialMenu({
	expanded,
	onDismiss,
	groups,
	style
}: {
	expanded: boolean;
	onDismiss: () => void;
	groups: MaterialMenuItem[][];
	style?: StyleProp<ViewStyle>;
}) {
	const visibleGroups = groups.filter((items) => items.length > 0);
	const scrollsAsOne = visibleGroups.length > 1;
	return (
		<Host matchContents style={[{ position: 'absolute', bottom: 0 }, style]}>
			<Box>
				<DropdownMenuPopup
					expanded={expanded}
					onDismissRequest={onDismiss}
					modifiers={scrollsAsOne ? [verticalScroll(), padding(0, 0, 0, 8)] : []}
				>
					{visibleGroups.map((items, groupIndex) => (
						<Fragment key={items[0]?.id}>
							{groupIndex > 0 ? <Spacer modifiers={[height(2)]} /> : null}
							<DropdownMenuGroup
								shapes={{ index: groupIndex, count: visibleGroups.length }}
								modifiers={scrollsAsOne ? [] : [verticalScroll()]}
							>
								{items.map((item, index) => (
									<MenuItem
										key={item.id}
										item={item}
										position={{ index, count: items.length }}
										onDismiss={onDismiss}
									/>
								))}
							</DropdownMenuGroup>
						</Fragment>
					))}
				</DropdownMenuPopup>
			</Box>
		</Host>
	);
}
