import { Host } from '@/ui/host';
import {
	Button,
	Circle,
	HStack,
	LazyVStack,
	ProgressView,
	Rectangle,
	ScrollView,
	Spacer,
	Text,
	VStack,
	ZStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	Animation,
	accessibilityLabel,
	animation,
	background,
	buttonStyle,
	contentTransition,
	defaultScrollAnchorForRole,
	disabled,
	environment,
	fixedSize,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	onGeometryChange,
	opacity,
	padding,
	shapes,
	textSelection,
	truncationMode
} from '@expo/ui/swift-ui/modifiers';
import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useState } from 'react';
import type { ColorValue } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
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
import { hashKey, motionAwareAnimation } from './swiftui-motion';

const mono = (textStyle: 'subheadline' | 'caption' | 'caption2', weight?: 'semibold') =>
	font({ textStyle, design: 'monospaced', weight });

const breathing = Animation.easeInOut({ duration: 0.9 }).repeat({
	repeatCount: 100_000,
	autoreverses: true
});

const LineRow = memo(function LineRow({
	line,
	accent
}: {
	line: InstallStreamLine;
	accent: string;
}) {
	const text = line.text === '' ? ' ' : line.text;
	const modifiers = [
		mono('caption'),
		frame({ maxWidth: Infinity, alignment: 'leading' }),
		fixedSize({ horizontal: false, vertical: true }),
		textSelection(true)
	];
	if (line.isError) {
		return <Text modifiers={[...modifiers, foregroundStyle(systemColors.red)]}>{text}</Text>;
	}
	const prefixEnd = servicePrefixEnd(line.text);
	if (prefixEnd === undefined)
		return <Text modifiers={[...modifiers, foregroundStyle(palette.text)]}>{text}</Text>;
	return (
		<Text modifiers={modifiers}>
			<Text modifiers={[foregroundStyle(accent)]}>{text.slice(0, prefixEnd)}</Text>
			<Text modifiers={[foregroundStyle(palette.text)]}>{text.slice(prefixEnd)}</Text>
		</Text>
	);
});

function useBreathing(isActive: boolean) {
	const reduceMotion = useReduceMotion();
	const [isOn, setIsOn] = useState(false);
	const isBreathing = isActive && !reduceMotion;
	useEffect(() => {
		setIsOn(isBreathing);
	}, [isBreathing]);
	const dimmed = isOn && isActive;
	return { dimmed, pulse: isBreathing ? [animation(breathing, dimmed)] : [] };
}

export function StreamLog({ lines, isRunning, showsCursor = true, header }: StreamLogProps) {
	const accent = useAccentColor();
	const { dimmed, pulse } = useBreathing(isRunning);
	return (
		<ScrollView
			modifiers={[
				frame({ maxWidth: Infinity, maxHeight: Infinity }),
				background(palette.background),
				environment({ key: 'colorScheme', value: 'dark' }),
				defaultScrollAnchorForRole('bottom', 'sizeChanges')
			]}
		>
			<LazyVStack
				alignment="leading"
				spacing={4}
				modifiers={[
					frame({ maxWidth: Infinity, alignment: 'leading' }),
					padding({ horizontal: 20, vertical: 14 })
				]}
			>
				{header ? <VStack modifiers={[padding({ bottom: 8 })]}>{header}</VStack> : null}
				{lines.map((line) => (
					<LineRow key={line.id} line={line} accent={accent} />
				))}
				{isRunning && showsCursor ? (
					<Text
						modifiers={[
							mono('caption'),
							foregroundStyle(lines.length === 0 ? palette.dim : palette.text),
							opacity(dimmed ? 0.25 : 1),
							...pulse
						]}
					>
						{lines.length === 0 ? 'starting ▊' : '▊'}
					</Text>
				) : showsCursor && lines.length === 0 ? (
					<Text modifiers={[mono('caption'), foregroundStyle(palette.dim)]}>no output</Text>
				) : null}
			</LazyVStack>
		</ScrollView>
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
		<Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					foregroundStyle(color),
					frame({ maxWidth: Infinity, minHeight: 46, maxHeight: 46 }),
					background(fill, shapes.capsule())
				]}
			>
				{title}
			</Text>
		</Button>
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
		<VStack spacing={8} modifiers={[padding({ horizontal: 20, top: 12, bottom: 16 })]}>
			<HStack spacing={10}>
				{copyableLines ? (
					<Button
						onPress={() => void copyLog(copyableLines)}
						modifiers={[
							buttonStyle('plain'),
							disabled(copyableLines.length === 0),
							opacity(copyableLines.length === 0 ? 0.4 : 1),
							accessibilityLabel('Copy log to clipboard')
						]}
					>
						<Image
							systemName="doc.on.clipboard"
							modifiers={[
								font({ textStyle: 'subheadline', weight: 'semibold' }),
								foregroundStyle(colors.label),
								frame({ width: 46, height: 46 }),
								background(colors.fill, shapes.circle())
							]}
						/>
					</Button>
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
						<ActionButton key="Hide" title="Hide" color="white" fill={accent} onPress={onHide} />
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
						<ActionButton key="Retry" title="Retry" color="white" fill={accent} onPress={onRetry} />
					</>
				) : (
					<ActionButton
						key={doneLabel(status)}
						title={doneLabel(status)}
						color="white"
						fill={tint}
						onPress={finish}
					/>
				)}
			</HStack>
			{isRunning ? (
				<Text modifiers={[mono('caption2'), foregroundStyle(colors.caption)]}>
					Hiding keeps the operation running.
				</Text>
			) : null}
		</VStack>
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
	const reduceMotion = useReduceMotion();
	const status = operation.status;
	const terminal = isTerminal(status);
	const isStatusMode = operation.presentation === 'status';
	const tint = phaseTint(status) ?? accent;
	const [ruleWidth, setRuleWidth] = useState(0);
	const { dimmed, pulse } = useBreathing(!terminal);

	const statusBanner = (() => {
		if (status.kind === 'failure') {
			const cancelled = status.message === 'Cancelled';
			return (
				<HStack
					alignment="top"
					spacing={10}
					modifiers={[
						frame({ maxWidth: Infinity, alignment: 'leading' }),
						padding({ horizontal: 14, vertical: 12 }),
						background(
							withOpacity(systemColors.red, 0.16),
							shapes.roundedRectangle({ cornerRadius: 14 })
						)
					]}
				>
					<Image
						systemName={cancelled ? 'slash.circle.fill' : 'exclamationmark.triangle.fill'}
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							foregroundStyle(systemColors.red)
						]}
					/>
					<VStack alignment="leading" spacing={3}>
						<Text
							modifiers={[
								font({ textStyle: 'subheadline', weight: 'semibold' }),
								foregroundStyle(palette.text)
							]}
						>
							{cancelled ? 'Operation cancelled' : 'Operation failed'}
						</Text>
						{!cancelled ? (
							<Text
								modifiers={[
									font({ textStyle: 'caption' }),
									foregroundStyle(palette.text),
									fixedSize({ horizontal: false, vertical: true }),
									textSelection(true)
								]}
							>
								{status.message}
							</Text>
						) : null}
					</VStack>
				</HStack>
			);
		}
		if (status.kind === 'success') {
			return (
				<HStack
					spacing={10}
					modifiers={[
						frame({ maxWidth: Infinity, alignment: 'leading' }),
						padding({ horizontal: 14, vertical: 12 }),
						background(
							withOpacity(systemColors.green, 0.16),
							shapes.roundedRectangle({ cornerRadius: 14 })
						)
					]}
				>
					<Image
						systemName="checkmark.circle.fill"
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							foregroundStyle(systemColors.green)
						]}
					/>
					<Text
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							foregroundStyle(palette.text),
							fixedSize({ horizontal: false, vertical: true })
						]}
					>
						{operation.statusDetail ?? 'Completed successfully'}
					</Text>
				</HStack>
			);
		}
		if (!isStatusMode) return null;
		const percent =
			operation.progressFraction !== undefined
				? `${Math.round(operation.progressFraction * 100)}%`
				: undefined;
		return (
			<HStack
				spacing={12}
				modifiers={[
					frame({ maxWidth: Infinity, alignment: 'leading' }),
					padding({ horizontal: 14, vertical: 12 }),
					background(palette.buttonFill, shapes.roundedRectangle({ cornerRadius: 14 }))
				]}
			>
				{percent !== undefined ? (
					<Text modifiers={[mono('subheadline', 'semibold'), foregroundStyle(accent)]}>
						{percent}
					</Text>
				) : (
					<ProgressView />
				)}
				<VStack alignment="leading" spacing={2}>
					<Text
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							foregroundStyle(palette.text)
						]}
					>
						{operation.currentPhase ?? 'Working…'}
					</Text>
					{operation.statusDetail ? (
						<Text
							modifiers={[
								font({ textStyle: 'caption' }),
								foregroundStyle(palette.dim),
								fixedSize({ horizontal: false, vertical: true })
							]}
						>
							{operation.statusDetail}
						</Text>
					) : null}
				</VStack>
			</HStack>
		);
	})();

	return (
		<Host style={{ flex: 1, backgroundColor: palette.background }}>
			<VStack
				spacing={0}
				modifiers={[
					background(palette.background),
					environment({ key: 'colorScheme', value: 'dark' })
				]}
			>
				<HStack spacing={10} modifiers={[padding({ horizontal: 20, top: 22, bottom: 14 })]}>
					<Circle
						modifiers={[
							foregroundStyle(tint),
							frame({ width: 9, height: 9 }),
							opacity(dimmed ? 0.35 : 1),
							...pulse
						]}
					/>
					<Text
						modifiers={[
							mono('subheadline', 'semibold'),
							foregroundStyle(palette.text),
							lineLimit(1),
							truncationMode('middle')
						]}
					>
						{operation.title}
					</Text>
					<Spacer minLength={12} />
					{operation.isServerSynced && !terminal ? (
						<Image
							systemName="antenna.radiowaves.left.and.right"
							modifiers={[
								font({ textStyle: 'caption2' }),
								foregroundStyle(palette.dim),
								accessibilityLabel('Following the server activity')
							]}
						/>
					) : null}
					<Text
						modifiers={[
							mono('caption'),
							foregroundStyle(tint),
							lineLimit(1),
							contentTransition('opacity'),
							...motionAwareAnimation(Motion.state, hashKey(phaseLabel(operation)), reduceMotion)
						]}
					>
						{phaseLabel(operation)}
					</Text>
				</HStack>

				<ZStack
					alignment="leading"
					modifiers={[
						frame({ maxWidth: Infinity, minHeight: 2, maxHeight: 2 }),
						onGeometryChange((size) => setRuleWidth(size.width))
					]}
				>
					<Rectangle modifiers={[foregroundStyle(palette.rule)]} />
					{operation.progressFraction !== undefined && !terminal ? (
						<Rectangle
							modifiers={[
								foregroundStyle(tint),
								frame({ width: ruleWidth * operation.progressFraction }),
								...motionAwareAnimation(Motion.gauge, operation.progressFraction, reduceMotion)
							]}
						/>
					) : isStatusMode && !terminal ? (
						<Rectangle
							modifiers={[foregroundStyle(tint), opacity(dimmed ? 0.25 : 0.85), ...pulse]}
						/>
					) : terminal ? (
						<Rectangle modifiers={[foregroundStyle(tint)]} />
					) : null}
				</ZStack>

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
			</VStack>
		</Host>
	);
}
