import { HStack, ProgressView, RNHostView, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, frame, opacity } from '@expo/ui/swift-ui/modifiers';

import { useReduceMotion } from './accessibility';
import {
	ArcaneLoadingView,
	useLoadingAppearance,
	type ArcaneLoadingViewProps
} from './arcane-loading-view';

export function ArcaneLoadingViewSwiftUI({
	label,
	variant = 'regular',
	fillsWidth = false
}: ArcaneLoadingViewProps & { fillsWidth?: boolean }) {
	const reduceMotion = useReduceMotion();
	const appeared = useLoadingAppearance(variant);
	const width = fillsWidth ? [frame({ maxWidth: Infinity })] : [];
	if (reduceMotion) {
		return (
			<ProgressView
				modifiers={[...width, opacity(appeared ? 1 : 0), accessibilityLabel(label ?? 'Loading')]}
			>
				{label ? <Text>{label}</Text> : null}
			</ProgressView>
		);
	}
	return (
		<HStack modifiers={width}>
			<RNHostView matchContents>
				<ArcaneLoadingView label={label} variant={variant} />
			</RNHostView>
		</HStack>
	);
}
