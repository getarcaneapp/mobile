import { use, useEffect, useEffectEvent, type ReactElement } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { showToast, Toasts } from '@/ui/toast';

import { ArcaneLoadingView } from './arcane-loading-view';
import { m3 } from './material-colors';
import {
	isValidURL,
	placeholderWidths,
	LoadsOnEndReachedContext,
	type PaginatedListFooterProps,
	type ResourceListContainerProps
} from './paginated-list.types';
import { groupPosition } from './grouped-flash-list';
import { LoadingCrossfadeView } from './motion-views';
import { SkeletonRect, SkeletonShimmer } from './skeleton';
import { GroupedRowSurface } from './virtualized-sectioned-list';
import { m3Type } from './type-scale';

export { ListUX } from './paginated-list.types';

function LoadMoreSpinner({ onLoadMore }: { onLoadMore: () => void }) {
	const loadsOnEndReached = use(LoadsOnEndReachedContext);
	const loadMore = useEffectEvent(onLoadMore);
	useEffect(() => {
		if (!loadsOnEndReached) loadMore();
	}, [loadsOnEndReached]);
	return (
		<View style={{ alignItems: 'center', paddingVertical: 16 }}>
			<ArcaneLoadingView label="Loading more…" variant="inline" />
		</View>
	);
}

export function PaginatedListFooter({
	hasMore,
	loadMoreError,
	onRetry,
	onLoadMore
}: PaginatedListFooterProps) {
	if (!hasMore) return null;
	if (loadMoreError !== undefined) {
		return (
			<Pressable
				onPress={onRetry}
				accessibilityRole="button"
				android_ripple={{ color: colors.separator as string }}
				style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
			>
				<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Retry loading more</Text>
			</Pressable>
		);
	}
	return <LoadMoreSpinner onLoadMore={onLoadMore} />;
}

function ListSkeleton({ label, compact }: Pick<ResourceListContainerProps, 'label' | 'compact'>) {
	const size = compact ? 32 : 40;
	return (
		<SkeletonShimmer>
			<View
				accessible
				accessibilityRole="progressbar"
				accessibilityLabel={label}
				pointerEvents="none"
				style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}
			>
				<View style={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 12 }}>
					<SkeletonRect width={72} height={10} />
				</View>
				{placeholderWidths.map((width, index) => (
					<GroupedRowSurface key={width} {...groupPosition(index, placeholderWidths.length)}>
						<View
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								paddingHorizontal: 16,
								paddingVertical: 12,
								gap: 16
							}}
						>
							<SkeletonRect width={size} height={size} cornerRadius={8} />
							<View style={{ gap: 7 }}>
								<SkeletonRect width={width} height={13} />
								{!compact ? (
									<SkeletonRect width={width + 28} height={10} fillOpacity={0.12} />
								) : null}
							</View>
						</View>
					</GroupedRowSurface>
				))}
			</View>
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
		<LoadingCrossfadeView
			showSkeleton={isLoading}
			skeleton={<ListSkeleton label={label} compact={compact} />}
		>
			{children}
		</LoadingCrossfadeView>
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
	return (
		<Pressable
			accessibilityRole="link"
			onPress={() =>
				void Linking.openURL(urlString).catch(() =>
					showToast(Toasts.error("Couldn't open the link."))
				)
			}
			android_ripple={{ color: colors.separator as string }}
		>
			{children}
		</Pressable>
	);
}
