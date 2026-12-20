import {
	Button,
	Group,
	HStack,
	Link,
	List,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	frame,
	listStyle,
	onAppear,
	padding,
	scrollDisabled
} from '@expo/ui/swift-ui/modifiers';
import type { ReactElement } from 'react';

import { ArcaneLoadingViewSwiftUI } from './arcane-loading-view-swiftui';
import {
	isValidURL,
	placeholderWidths,
	type PaginatedListFooterProps,
	type ResourceListContainerProps
} from './paginated-list.types';

import { SkeletonRect, SkeletonShimmer } from './skeleton';
import { LoadingCrossfade } from './swiftui-motion';

export { ListUX } from './paginated-list.types';

export function PaginatedListFooter({
	hasMore,
	loadMoreError,
	onRetry,
	onLoadMore
}: PaginatedListFooterProps) {
	if (!hasMore) return null;
	if (loadMoreError !== undefined) {
		return (
			<Button onPress={onRetry} modifiers={[frame({ maxWidth: Infinity })]}>
				<Text>Retry loading more</Text>
			</Button>
		);
	}
	return (
		<Group modifiers={[onAppear(onLoadMore)]}>
			<ArcaneLoadingViewSwiftUI label="Loading more…" variant="inline" fillsWidth />
		</Group>
	);
}

function ListSkeleton({ label, compact }: Pick<ResourceListContainerProps, 'label' | 'compact'>) {
	const size = compact ? 28 : 36;
	return (
		<SkeletonShimmer>
			<List
				modifiers={[
					listStyle('insetGrouped'),
					scrollDisabled(true),
					accessibilityElement('ignore'),
					accessibilityLabel(label)
				]}
			>
				<Section header={<SkeletonRect width={72} height={10} />}>
					{placeholderWidths.map((width) => (
						<HStack key={width} spacing={12} modifiers={[padding({ vertical: compact ? 0 : 5 })]}>
							<SkeletonRect width={size} height={size} cornerRadius={8} />
							<VStack alignment="leading" spacing={7}>
								<SkeletonRect width={width} height={13} />
								{!compact ? (
									<SkeletonRect width={width + 28} height={10} fillOpacity={0.12} />
								) : null}
							</VStack>
							<Spacer />
						</HStack>
					))}
				</Section>
			</List>
		</SkeletonShimmer>
	);
}

export function ResourceListContainer({
	isLoading,
	label,
	compact,
	children
}: ResourceListContainerProps) {
	return (
		<LoadingCrossfade
			showSkeleton={isLoading}
			skeleton={<ListSkeleton label={label} compact={compact} />}
		>
			{children}
		</LoadingCrossfade>
	);
}

export function SafeExternalLink({
	urlString,
	children
}: {
	urlString: string;
	children: ReactElement;
}) {
	if (!isValidURL(urlString)) return null;
	return <Link destination={urlString}>{children}</Link>;
}
