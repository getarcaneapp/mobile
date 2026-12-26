import { Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useSegments } from 'expo-router';

import { useNavigationLayout } from '@/features/navigation/use-navigation-layout';
import { useClientManager } from '@/stores/client-manager';
import { colors } from '@/theme/colors';
import { useAccentColor } from '@/theme/accent';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { GlassSurface } from '@/ui/glass';
import { Icon } from '@/ui/Icon';

import { dismissToast, useToastPresenter, type Toast } from './presenter';

const barClearance = 60;
const demoAccessoryClearance = 56;
const dockInset = Platform.OS === 'ios' ? 21 : 15;
const capsule = { borderRadius: 999, borderCurve: 'continuous' } as const;

function ToastProgress({ toast }: { toast: Toast }) {
	const reduceMotion = useReduceMotion();
	const fraction = toast.activityProgress;
	const running = toast.activityState === 'running' || (toast.isPersistent && !toast.activityState);
	if (fraction === undefined && !running) return null;

	return (
		<Animated.View
			pointerEvents="none"
			style={[
				{
					position: 'absolute',
					top: 0,
					bottom: 0,
					left: 0,
					backgroundColor: toast.symbolTint ?? colors.secondaryLabel,
					opacity: 0.18
				},
				fraction === undefined && !reduceMotion
					? {
							width: '50%',
							animationName: {
								from: { transform: [{ translateX: '-100%' }] },
								to: { transform: [{ translateX: '200%' }] }
							},
							animationDuration: 1800,
							animationTimingFunction: 'linear',
							animationIterationCount: 'infinite'
						}
					: {
							width: '100%',
							transformOrigin: 'left center',
							transform: [{ scaleX: fraction ?? 1 }],
							transitionProperty: 'transform',
							transitionDuration: reduceMotion ? 0 : Motion.state.duration
						}
			]}
		/>
	);
}

export function ToastHost({ reservesTabBarSpace = true }: { reservesTabBarSpace?: boolean }) {
	const toast = useToastPresenter((s) => s.activeToast);
	const insets = useSafeAreaInsets();
	const showsTabBar = useNavigationLayout() === 'tabBar';
	const showsDemo = useClientManager((s) => s.isDemoActive) && Platform.OS === 'ios';
	const tabBarClearance = barClearance + (showsDemo ? demoAccessoryClearance : 0);
	return (
		<View
			pointerEvents="box-none"
			style={{
				position: 'absolute',
				left: 0,
				right: 0,
				bottom: insets.bottom + (reservesTabBarSpace && showsTabBar ? tabBarClearance : 0)
			}}
		>
			{toast ? (
				<ToastCapsule
					key={toast.id}
					toast={toast}
					inset={reservesTabBarSpace && showsTabBar ? dockInset : 15}
				/>
			) : null}
		</View>
	);
}

function ToastCapsule({ toast, inset }: { toast: Toast; inset: number }) {
	const segments = useSegments() as string[];
	const tapAction =
		toast.tapAction ??
		(toast.activityID !== undefined && segments[0] === '(tabs)'
			? () => router.push(`/(tabs)/${segments[1] ?? '(dashboard)'}/activity-center` as never)
			: undefined);
	const accent = useAccentColor();
	const { fontScale } = useWindowDimensions();
	const isActivity = toast.activityState !== undefined;
	const swipe = Gesture.Pan().onEnd((event) => {
		if (event.translationY > 30) scheduleOnRN(dismissToast);
	});
	const height = 50 * Math.max(fontScale, 1);

	const content = (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 10,
				paddingHorizontal: 18,
				minHeight: height
			}}
		>
			{toast.symbol ? (
				<Icon
					name={toast.symbol}
					color={toast.symbolTint ?? colors.label}
					size={isActivity ? 17 : 20}
				/>
			) : null}
			<Text
				numberOfLines={isActivity ? 1 : 2}
				style={{
					flex: 1,
					color: colors.label,
					fontSize: isActivity ? 15 : 17,
					fontWeight: isActivity ? '500' : '400'
				}}
			>
				{toast.title}
			</Text>
			{toast.activityProgress !== undefined ? (
				<Text style={{ fontSize: 12, color: colors.secondaryLabel, fontVariant: ['tabular-nums'] }}>
					{`${Math.round(toast.activityProgress * 100)}%`}
				</Text>
			) : null}
			{toast.actionTitle && toast.action ? (
				<Pressable
					accessibilityRole="button"
					hitSlop={14}
					onPress={() => {
						if (toast.action?.()) dismissToast();
					}}
				>
					<Text style={{ color: accent, fontSize: 17 }}>{toast.actionTitle}</Text>
				</Pressable>
			) : null}
		</View>
	);

	return (
		<GestureDetector gesture={swipe}>
			<Animated.View
				entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)}
				exiting={FadeOut.duration(200).reduceMotion(ReduceMotion.System)}
				style={{ paddingHorizontal: inset }}
				accessibilityRole="alert"
			>
				<GlassSurface style={capsule}>
					<View style={{ ...capsule, overflow: 'hidden' }}>
						<ToastProgress toast={toast} />
						{tapAction ? (
							<Pressable
								accessibilityRole="button"
								onPress={() => {
									tapAction();
									dismissToast();
								}}
							>
								{content}
							</Pressable>
						) : (
							content
						)}
					</View>
				</GlassSurface>
			</Animated.View>
		</GestureDetector>
	);
}
