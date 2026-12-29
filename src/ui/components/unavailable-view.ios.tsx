import { Button, ContentUnavailableView, Group, ProgressView, VStack } from '@expo/ui/swift-ui';
import type { ModifierConfig } from '@expo/ui/swift-ui/modifiers';
import { disabled, fixedSize, font, frame, padding, tint } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';

import { systemColors } from '@/theme/colors';

import type { UnavailableViewProps } from './unavailable-view.types';

export type { UnavailableAction, UnavailableViewProps } from './unavailable-view.types';

const actionsSpacing = -17;
const actionsLift = 14;

export function UnavailableView({
	title,
	systemImage,
	description,
	actions = [],
	fills = true,
	children,
	modifiers = []
}: UnavailableViewProps & { modifiers?: ModifierConfig[] }) {
	const hasChildren = children !== undefined && children !== null;
	const hasActions = actions.length > 0 || hasChildren;
	return (
		<VStack
			spacing={hasActions ? actionsSpacing : 0}
			modifiers={[
				frame(fills ? { maxWidth: Infinity, maxHeight: Infinity } : { maxWidth: Infinity }),
				padding({ bottom: hasActions && fills ? actionsLift : 0 }),
				...modifiers
			]}
		>
			<ContentUnavailableView
				modifiers={[fixedSize({ horizontal: false, vertical: true })]}
				title={title}
				systemImage={systemImage as SFSymbol}
				description={description}
			/>
			{actions.length > 0 ? (
				<VStack spacing={12}>
					{actions.map((action) =>
						action.isBusy ? (
							<ProgressView key={action.title} />
						) : (
							<Button
								key={action.title}
								label={action.title}
								role={action.isDestructive ? 'destructive' : undefined}
								onPress={action.onPress}
								modifiers={[
									font({ textStyle: 'subheadline' }),
									disabled(action.disabled ?? false),
									...(action.isDestructive ? [tint(systemColors.red)] : [])
								]}
							/>
						)
					)}
				</VStack>
			) : null}
			{hasChildren ? (
				<Group modifiers={[font({ textStyle: 'subheadline' })]}>{children}</Group>
			) : null}
		</VStack>
	);
}
