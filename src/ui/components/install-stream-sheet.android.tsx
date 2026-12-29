import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useRef, useState } from 'react';
import {
	ActivityIndicator,
	FlatList,
	Pressable,
	Text,
	View,
	type ColorValue,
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
	type InstallStreamSheetProps,
	type StreamActionsProps,
	type StreamLogProps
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

function useBlink(isActive: boolean) {
	const reduceMotion = useReduceMotion();
	const blink = useSharedValue(1);
	useEffect(() => {
		if (isActive && !reduceMotion)
			blink.set(withRepeat(withTiming(0, { duration: 900 }), -1, true));
		else {
			cancelAnimation(blink);
			blink.set(1);
		}
	}, [isActive, reduceMotion, blink]);
	return blink;
}

export function StreamLog({ lines, isRunning, showsCursor = true, header }: StreamLogProps) {
	const accent = useAccentColor();
	const scroll = useRef<FlatList<InstallStreamLine>>(null);
	const following = useRef(true);
	const blink = useBlink(isRunning);
	const cursorStyle = useAnimatedStyle(() => ({ opacity: 0.25 + 0.75 * blink.value }));
	return (
		<FlatList
			ref={scroll}
			data={lines}
			keyExtractor={streamLineKey}
			renderItem={renderStreamLine}
			extraData={accent}
			initialNumToRender={40}
			maxToRenderPerBatch={60}
			windowSize={11}
			style={{ flex: 1, backgroundColor: palette.background }}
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
			ListHeaderComponent={header ?? undefined}
			ListFooterComponent={
				isRunning && showsCursor ? (
					<Animated.Text
						style={[
							{
								fontFamily: monoFamily,
								fontSize: 12,
								color: lines.length === 0 ? palette.dim : palette.text
							},
							cursorStyle
						]}
					>
						{lines.length === 0 ? 'starting ▊' : '▊'}
					</Animated.Text>
				) : showsCursor && lines.length === 0 ? (
					<Text style={{ fontFamily: monoFamily, fontSize: 12, color: palette.dim }}>
						no output
					</Text>
				) : undefined
			}
		/>
	);
}

async function copyLog(lines: readonly InstallStreamLine[]) {
	await Clipboard.setStringAsync(lines.map((line) => line.text).join('\n'));
	showToast(Toasts.copied('Logs copied'));
}

function ActionButton({
	title,
	color,
	fill,
	onPress
}: {
	title: string;
	color: ColorValue;
	fill: ColorValue;
	onPress: () => void;
}) {
	return (
		<Pressable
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
			<Text style={{ color, fontSize: 14, fontWeight: '600' }}>{title}</Text>
		</Pressable>
	);
}

export function StreamActions({
	status,
	copyableLines,
	tint,
	colors,
	onCancel,
	onDone,
	onHide,
	onRetry
}: StreamActionsProps) {
	const accent = useAccentColor();
	const isRunning = !isTerminal(status);
	const finish = () => {
		onDone();
		onHide();
	};
	return (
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
				{copyableLines ? (
					<Pressable
						onPress={() => void copyLog(copyableLines)}
						disabled={copyableLines.length === 0}
						accessibilityRole="button"
						accessibilityLabel="Copy log to clipboard"
						android_ripple={{ color: '#FFFFFF33', borderless: true }}
						style={{
							width: 46,
							height: 46,
							borderRadius: 23,
							backgroundColor: colors.fill,
							alignItems: 'center',
							justifyContent: 'center',
							opacity: copyableLines.length === 0 ? 0.4 : 1
						}}
					>
						<Icon name="doc.on.clipboard" size={18} color={colors.label} />
					</Pressable>
				) : null}
				{isRunning ? (
					<>
						<ActionButton
							key="Cancel"
							title="Cancel"
							color={systemColors.red}
							fill={colors.fill}
							onPress={onCancel}
						/>
						<ActionButton key="Hide" title="Hide" color="#FFFFFF" fill={accent} onPress={onHide} />
					</>
				) : status.kind === 'failure' && onRetry ? (
					<>
						<ActionButton
							key="Close"
							title="Close"
							color={colors.label}
							fill={colors.fill}
							onPress={finish}
						/>
						<ActionButton
							key="Retry"
							title="Retry"
							color="#FFFFFF"
							fill={accent}
							onPress={onRetry}
						/>
					</>
				) : (
					<ActionButton
						key={doneLabel(status)}
						title={doneLabel(status)}
						color="#FFFFFF"
						fill={tint}
						onPress={finish}
					/>
				)}
			</View>
			{isRunning ? (
				<Text style={{ fontFamily: monoFamily, fontSize: 11, color: colors.caption }}>
					Hiding keeps the operation running.
				</Text>
			) : null}
		</View>
	);
}

const consoleColors = {
	label: palette.text,
	fill: palette.buttonFill,
	caption: palette.dim
};

export function InstallStreamSheet({
	operation,
	onCancel,
	onDone,
	onHide,
	onRetry
}: InstallStreamSheetProps) {
	const accent = useAccentColor();
	const status = operation.status;
	const terminal = isTerminal(status);
	const isStatusMode = operation.presentation === 'status';
	const tint = phaseTint(status) ?? accent;
	const [width, setWidth] = useState(0);
	const blink = useBlink(!terminal);
	const dotStyle = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * blink.value }));
	const indeterminateStyle = useAnimatedStyle(() => ({ opacity: 0.25 + 0.6 * blink.value }));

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

			<StreamLog
				lines={operation.lines}
				isRunning={!terminal}
				showsCursor={!isStatusMode}
				header={statusBanner}
			/>
			<StreamActions
				status={status}
				copyableLines={operation.lines}
				tint={tint}
				colors={consoleColors}
				onCancel={onCancel}
				onDone={onDone}
				onHide={onHide}
				onRetry={onRetry}
			/>
		</View>
	);
}
