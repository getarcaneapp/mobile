import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import {
	Pressable,
	type PressableProps,
	type StyleProp,
	type ViewStyle,
	type LayoutChangeEvent
} from 'react-native';
import Animated, {
	FadeIn,
	FadeOut,
	LayoutAnimationConfig,
	ReduceMotion,
	interpolate,
	useAnimatedScrollHandler,
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withSpring,
	withTiming,
	type AnimatedScrollViewProps,
	type SharedValue
} from 'react-native-reanimated';

import { springConfig, timingConfig } from '@/theme/motion';
import { Motion, type MotionToken } from '@/theme/tokens';

import { useReduceMotion } from './accessibility';

export function animateTo(token: MotionToken, value: number, delayMs = 0) {
	const animation =
		token.type === 'spring'
			? withSpring(value, springConfig(token.response, token.dampingFraction))
			: withTiming(value, timingConfig(token));
	return delayMs > 0 ? withDelay(delayMs, animation) : animation;
}

export const seenEntranceIdentities = new Set<string>();

type EntranceProps = {
	id: string;
	index?: number;
	children: ReactNode;
	style?: StyleProp<ViewStyle>;
};

export function CardEntranceView({ id, index = 0, children, style }: EntranceProps) {
	const reduceMotion = useReduceMotion();
	const [alreadyPlayed] = useState(() => seenEntranceIdentities.has(id));
	const progress = useSharedValue(alreadyPlayed ? 1 : 0);

	useEffect(() => {
		if (seenEntranceIdentities.has(id) && alreadyPlayed) return;
		seenEntranceIdentities.add(id);
		progress.set(
			reduceMotion
				? animateTo(Motion.reducedFallback, 1)
				: animateTo(Motion.entrance, 1, index * Motion.stagger)
		);
	}, [id, index, reduceMotion, alreadyPlayed, progress]);

	const animated = useAnimatedStyle(() => ({
		opacity: Math.min(progress.value, 1),
		transform: [{ scale: reduceMotion ? 1 : interpolate(progress.value, [0, 1], [0.97, 1]) }]
	}));
	return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export function StaggeredRevealView({
	index,
	children,
	style
}: Omit<EntranceProps, 'id'> & { index: number }) {
	const reduceMotion = useReduceMotion();
	const progress = useSharedValue(0);

	useEffect(() => {
		progress.set(
			reduceMotion
				? animateTo(Motion.reducedFallback, 1)
				: animateTo(Motion.entrance, 1, index * Motion.stagger)
		);
	}, [index, reduceMotion, progress]);

	const animated = useAnimatedStyle(() => ({
		opacity: Math.min(progress.value, 1),
		transform: [{ translateY: reduceMotion ? 0 : interpolate(progress.value, [0, 1], [6, 0]) }]
	}));
	return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

type ScrollEdgeContext = { scrollY: SharedValue<number>; viewportHeight: SharedValue<number> };
const ScrollEdgeFadeContext = createContext<ScrollEdgeContext | null>(null);

export function ScrollEdgeFadeScrollView({
	children,
	onLayout,
	...rest
}: AnimatedScrollViewProps & { children: ReactNode }) {
	const scrollY = useSharedValue(0);
	const viewportHeight = useSharedValue(0);
	const onScroll = useAnimatedScrollHandler((event) => {
		scrollY.set(event.contentOffset.y);
	});
	return (
		<ScrollEdgeFadeContext value={{ scrollY, viewportHeight }}>
			<Animated.ScrollView
				{...rest}
				onScroll={onScroll}
				scrollEventThrottle={16}
				onLayout={(event: LayoutChangeEvent) => {
					viewportHeight.set(event.nativeEvent.layout.height);
					if (typeof onLayout === 'function') onLayout(event);
				}}
			>
				{children}
			</Animated.ScrollView>
		</ScrollEdgeFadeContext>
	);
}

export function ScrollEdgeFade({
	scales = true,
	children,
	style
}: {
	scales?: boolean;
	children: ReactNode;
	style?: StyleProp<ViewStyle>;
}) {
	const context = use(ScrollEdgeFadeContext);
	const reduceMotion = useReduceMotion();
	const top = useSharedValue(0);
	const height = useSharedValue(0);
	const fallbackScroll = useSharedValue(0);
	const fallbackViewport = useSharedValue(0);
	const scrollY = context?.scrollY ?? fallbackScroll;
	const viewport = context?.viewportHeight ?? fallbackViewport;
	const shouldScale = scales && !reduceMotion;

	const animated = useAnimatedStyle(() => {
		if (height.value <= 0 || viewport.value <= 0) return { opacity: 1, transform: [{ scale: 1 }] };
		const visibleTop = top.value - scrollY.value;
		const visibleBottom = visibleTop + height.value;
		const overTop = Math.max(0, -visibleTop);
		const overBottom = Math.max(0, visibleBottom - viewport.value);
		const phase = Math.min(Math.max(overTop, overBottom) / height.value, 1);
		return {
			opacity: 1 - 0.45 * phase,
			transform: [{ scale: shouldScale ? 1 - 0.03 * phase : 1 }]
		};
	});

	return (
		<Animated.View
			style={[style, animated]}
			onLayout={(event) => {
				top.set(event.nativeEvent.layout.y);
				height.set(event.nativeEvent.layout.height);
			}}
		>
			{children}
		</Animated.View>
	);
}

export function LoadingCrossfadeView({
	showSkeleton,
	animatesTransition = true,
	skeleton,
	children,
	style
}: {
	showSkeleton: boolean;
	animatesTransition?: boolean;
	skeleton: ReactNode;
	children: ReactNode;
	style?: StyleProp<ViewStyle>;
}) {
	if (!animatesTransition) return <>{showSkeleton ? skeleton : children}</>;
	return (
		<LayoutAnimationConfig skipEntering>
			<Animated.View
				key={showSkeleton ? 'skeleton' : 'content'}
				style={[{ flex: 1 }, style]}
				entering={
					showSkeleton
						? undefined
						: FadeIn.duration(Motion.state.duration).reduceMotion(ReduceMotion.System)
				}
				exiting={
					showSkeleton
						? FadeOut.duration(Motion.earlyFade.duration).reduceMotion(ReduceMotion.System)
						: undefined
				}
			>
				{showSkeleton ? skeleton : children}
			</Animated.View>
		</LayoutAnimationConfig>
	);
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function PressableScale({
	style,
	onPressIn,
	onPressOut,
	...rest
}: PressableProps & { style?: StyleProp<ViewStyle> }) {
	const reduceMotion = useReduceMotion();
	const pressed = useSharedValue(0);
	const animated = useAnimatedStyle(() => ({
		opacity: interpolate(pressed.value, [0, 1], [1, 0.8]),
		transform: [{ scale: reduceMotion ? 1 : interpolate(pressed.value, [0, 1], [1, 0.94]) }]
	}));
	return (
		<AnimatedPressable
			{...rest}
			style={[style, animated]}
			onPressIn={(event) => {
				pressed.set(reduceMotion ? 1 : animateTo(Motion.press, 1));
				onPressIn?.(event);
			}}
			onPressOut={(event) => {
				pressed.set(reduceMotion ? 0 : animateTo(Motion.press, 0));
				onPressOut?.(event);
			}}
		/>
	);
}

export function CardRowPressable({
	style,
	onPressIn,
	onPressOut,
	...rest
}: PressableProps & { style?: StyleProp<ViewStyle> }) {
	const pressed = useSharedValue(0);
	const animated = useAnimatedStyle(() => ({
		opacity: interpolate(pressed.value, [0, 1], [1, 0.65]),
		transform: [{ scale: interpolate(pressed.value, [0, 1], [1, 0.99]) }]
	}));
	return (
		<AnimatedPressable
			{...rest}
			style={[style, animated]}
			onPressIn={(event) => {
				pressed.set(animateTo(Motion.state, 1));
				onPressIn?.(event);
			}}
			onPressOut={(event) => {
				pressed.set(animateTo(Motion.state, 0));
				onPressOut?.(event);
			}}
		/>
	);
}
