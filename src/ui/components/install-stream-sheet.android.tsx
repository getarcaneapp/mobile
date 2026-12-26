import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useRef, useState } from 'react';
import {
	ActivityIndicator,
	FlatList,
	Pressable,
	Text,
	View,
	type ListRenderItemInfo,
	type NativeScrollEvent,
	type NativeSyntheticEvent
} from 'react-native';
import Animated, {
	cancelAnimation,
	useAnimatedStyle,
	useSharedValue,
	withRepeat,
	withTiming
} from 'react-native-reanimated';

import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { Toasts, showToast } from '@/ui/toast';

import { useReduceMotion } from './accessibility';
import {
	consolePalette as palette,
	doneLabel,
	isTerminal,
	phaseLabel,
	phaseTint,
	servicePrefixEnd,
	type InstallStreamLine,
	type InstallStreamSheetProps
} from './install-stream.types';
import { monoFamily } from './type-scale';

const StreamLineText = memo(function StreamLineText({
	line,
	accent
}: {
	line: InstallStreamLine;
	accent: string;
}) {
	const text = line.text === '' ? ' ' : line.text;
	const prefixEnd = line.isError ? undefined : servicePrefixEnd(line.text);
	return (
		<Text
			selectable
			style={{
				fontFamily: monoFamily,
				fontSize: 12,
				color: line.isError ? systemColors.red : palette.text
			}}
		>
			{prefixEnd !== undefined ? (
				<>
					<Text style={{ color: accent }}>{text.slice(0, prefixEnd)}</Text>
					{text.slice(prefixEnd)}
				</>
			) : (
				text
			)}
		</Text>
	);
});

const followTolerance = 40;

function isAtEnd({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>): boolean {
	const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
	return contentOffset.y + layoutMeasurement.height >= contentSize.height - followTolerance;
}

const streamLineKey = (line: InstallStreamLine) => line.id;

function StreamLine({ line }: { line: InstallStreamLine }) {
	const accent = useAccentColor();
	return <StreamLineText line={line} accent={accent} />;
}

const renderStreamLine = ({ item }: ListRenderItemInfo<InstallStreamLine>) => (
	<StreamLine line={item} />
);

export function InstallStreamSheet({
	operation,
	onCancel,
	onDone,
	onHide,
	onRetry
}: InstallStreamSheetProps) {
	const accent = useAccentColor();
	const reduceMotion = useReduceMotion();
	const status = operation.status;
	const terminal = isTerminal(status);
	const isStatusMode = operation.presentation === 'status';
	const tint = phaseTint(status) ?? accent;
	const scroll = useRef<FlatList<InstallStreamLine>>(null);
	const following = useRef(true);
	const [width, setWidth] = useState(0);
	const blink = useSharedValue(1);

	useEffect(() => {
		if (!terminal && !reduceMotion)
			blink.set(withRepeat(withTiming(0, { duration: 900 }), -1, true));
		else {
			cancelAnimation(blink);
			blink.set(1);
		}
	}, [terminal, reduceMotion, blink]);
	const dotStyle = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * blink.value }));
	const cursorStyle = useAnimatedStyle(() => ({ opacity: 0.25 + 0.75 * blink.value }));
	const indeterminateStyle = useAnimatedStyle(() => ({ opacity: 0.25 + 0.6 * blink.value }));

	const copyTranscript = async () => {
		await Clipboard.setStringAsync(operation.lines.map((l) => l.text).join('\n'));
		showToast(Toasts.copied('Logs copied'));
	};

	const flatButton = (title: string, textColor: string, fill: string, onPress: () => void) => (
		<Pressable
			key={title}
			onPress={onPress}
			accessibilityRole="button"
			android_ripple={{ color: '#FFFFFF33' }}
			style={{
				flex: 1,
				height: 46,
				borderRadius: 23,
				overflow: 'hidden',
				backgroundColor: fill,
				alignItems: 'center',
				justifyContent: 'center'
			}}
		>
			<Text style={{ color: textColor, fontSize: 14, fontWeight: '600' }}>{title}</Text>
		</Pressable>
	);

	const statusBanner = (() => {
		if (status.kind === 'failure') {
			const cancelled = status.message === 'Cancelled';
			return (
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'flex-start',
						gap: 10,
						paddingHorizontal: 14,
						paddingVertical: 12,
						borderRadius: 14,
						backgroundColor: withOpacity(systemColors.red, 0.16),
						marginBottom: 8
					}}
				>
					<Icon
						name={cancelled ? 'slash.circle.fill' : 'exclamationmark.triangle.fill'}
						size={18}
						color={systemColors.red}
					/>
					<View style={{ flex: 1, gap: 3 }}>
						<Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
							{cancelled ? 'Operation cancelled' : 'Operation failed'}
						</Text>
						{!cancelled ? (
							<Text selectable style={{ color: palette.text, fontSize: 12 }}>
								{status.message}
							</Text>
						) : null}
					</View>
				</View>
			);
		}
		if (status.kind === 'success') {
			return (
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 10,
						paddingHorizontal: 14,
						paddingVertical: 12,
						borderRadius: 14,
						backgroundColor: withOpacity(systemColors.green, 0.16),
						marginBottom: 8
					}}
				>
					<Icon name="checkmark.circle.fill" size={18} color={systemColors.green} />
					<Text style={{ flex: 1, color: palette.text, fontSize: 14, fontWeight: '600' }}>
						{operation.statusDetail ?? 'Completed successfully'}
					</Text>
				</View>
			);
		}
		if (!isStatusMode) return undefined;
		const percent =
			operation.progressFraction !== undefined
				? `${Math.round(operation.progressFraction * 100)}%`
				: undefined;
		return (
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 12,
					paddingHorizontal: 14,
					paddingVertical: 12,
					borderRadius: 14,
					backgroundColor: palette.buttonFill,
					marginBottom: 8
				}}
			>
				{percent !== undefined ? (
					<Text
						style={{
							fontFamily: monoFamily,
							fontSize: 14,
							fontWeight: '600',
							color: accent,
							fontVariant: ['tabular-nums']
						}}
					>
						{percent}
					</Text>
				) : (
					<ActivityIndicator size="small" color={accent} />
				)}
				<View style={{ flex: 1, gap: 2 }}>
					<Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
						{operation.currentPhase ?? 'Working…'}
					</Text>
					{operation.statusDetail ? (
						<Text style={{ color: palette.dim, fontSize: 12 }}>{operation.statusDetail}</Text>
					) : null}
				</View>
			</View>
		);
	})();

	return (
		<View style={{ flex: 1, backgroundColor: palette.background }}>
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 10,
					paddingHorizontal: 20,
					paddingTop: 22,
					paddingBottom: 14
				}}
			>
				<Animated.View
					style={[{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: tint }, dotStyle]}
				/>
				<Text
					numberOfLines={1}
					ellipsizeMode="middle"
					style={{
						flexShrink: 1,
						fontFamily: monoFamily,
						fontSize: 14,
						fontWeight: '600',
						color: palette.text
					}}
				>
					{operation.title}
				</Text>
				<View style={{ flex: 1, minWidth: 12 }} />
				{operation.isServerSynced && !terminal ? (
					<View accessible accessibilityLabel="Following the server activity">
						<Icon name="antenna.radiowaves.left.and.right" size={12} color={palette.dim} />
					</View>
				) : null}
				<Text numberOfLines={1} style={{ fontFamily: monoFamily, fontSize: 12, color: tint }}>
					{phaseLabel(operation)}
				</Text>
			</View>

			<View
				style={{ height: 2, backgroundColor: palette.rule }}
				onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
			>
				{operation.progressFraction !== undefined && !terminal ? (
					<View
						style={{ height: 2, width: width * operation.progressFraction, backgroundColor: tint }}
					/>
				) : isStatusMode && !terminal ? (
					<Animated.View style={[{ height: 2, backgroundColor: tint }, indeterminateStyle]} />
				) : terminal ? (
					<View style={{ height: 2, backgroundColor: tint }} />
				) : null}
			</View>

			<FlatList
				ref={scroll}
				data={operation.lines}
				keyExtractor={streamLineKey}
				renderItem={renderStreamLine}
				extraData={accent}
				initialNumToRender={40}
				maxToRenderPerBatch={60}
				windowSize={11}
				style={{ flex: 1 }}
				contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14, gap: 4 }}
				onScrollBeginDrag={() => {
					following.current = false;
				}}
				onScrollEndDrag={(event) => {
					following.current = isAtEnd(event);
				}}
				onMomentumScrollEnd={(event) => {
					following.current = isAtEnd(event);
				}}
				onContentSizeChange={() => {
					if (following.current) scroll.current?.scrollToEnd({ animated: false });
				}}
				ListHeaderComponent={statusBanner}
				ListFooterComponent={
					!terminal && !isStatusMode ? (
						<Animated.Text
							style={[
								{
									fontFamily: monoFamily,
									fontSize: 12,
									color: operation.lines.length === 0 ? palette.dim : palette.text
								},
								cursorStyle
							]}
						>
							{operation.lines.length === 0 ? 'starting ▊' : '▊'}
						</Animated.Text>
					) : terminal && !isStatusMode && operation.lines.length === 0 ? (
						<Text style={{ fontFamily: monoFamily, fontSize: 12, color: palette.dim }}>
							no output
						</Text>
					) : undefined
				}
			/>

			<View
				style={{
					paddingHorizontal: 20,
					paddingTop: 12,
					paddingBottom: 16,
					gap: 8,
					alignItems: 'center'
				}}
			>
				<View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
					<Pressable
						onPress={() => void copyTranscript()}
						disabled={operation.lines.length === 0}
						accessibilityRole="button"
						accessibilityLabel="Copy log to clipboard"
						android_ripple={{ color: '#FFFFFF33', borderless: true }}
						style={{
							width: 46,
							height: 46,
							borderRadius: 23,
							backgroundColor: palette.buttonFill,
							alignItems: 'center',
							justifyContent: 'center',
							opacity: operation.lines.length === 0 ? 0.4 : 1
						}}
					>
						<Icon name="doc.on.clipboard" size={18} color={palette.text} />
					</Pressable>
					{!terminal ? (
						<>
							{flatButton('Cancel', systemColors.red, palette.buttonFill, onCancel)}
							{flatButton('Hide', '#FFFFFF', accent, onHide)}
						</>
					) : status.kind === 'failure' && onRetry ? (
						<>
							{flatButton('Close', palette.text, palette.buttonFill, () => {
								onDone();
								onHide();
							})}
							{flatButton('Retry', '#FFFFFF', accent, onRetry)}
						</>
					) : (
						flatButton(doneLabel(status), '#FFFFFF', tint, () => {
							onDone();
							onHide();
						})
					)}
				</View>
				{!terminal ? (
					<Text style={{ fontFamily: monoFamily, fontSize: 11, color: palette.dim }}>
						Hiding keeps the operation running.
					</Text>
				) : null}
			</View>
		</View>
	);
}
