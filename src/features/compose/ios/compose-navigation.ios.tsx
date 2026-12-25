import { NavigationDestination, NavigationStack } from '@expo/ui/swift-ui';
import type { ModifierConfig } from '@expo/ui/swift-ui/modifiers';
import { createContext, useContext, useState, type ReactNode } from 'react';

export const ComposeDestinationRendererContext = createContext<(value: string) => ReactNode>(
	() => null
);

export function ComposeNavigationStack({
	children,
	modifiers
}: {
	children: ReactNode;
	modifiers?: ModifierConfig[];
}) {
	const renderDestination = useContext(ComposeDestinationRendererContext);
	const [path, setPath] = useState<string[]>([]);
	return (
		<NavigationStack path={path} onPathChange={setPath} modifiers={modifiers}>
			{children}
			{path.map((value) => (
				<NavigationDestination key={value} value={value}>
					{renderDestination(value)}
				</NavigationDestination>
			))}
		</NavigationStack>
	);
}
