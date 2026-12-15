import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react';
import { Keys, useStoredString } from '@/core/storage';
import {
	Dimensions,
	FlatList,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
	useWindowDimensions,
	type NativeScrollEvent,
	type NativeSyntheticEvent
} from 'react-native';
import { KeyboardStickyView, useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';

import { AndroidToolbar } from './android-toolbar';
import { lightHaptic } from './container-actions';
import { StandaloneErrorBanner } from './standalone-error-banner';
import type { TerminalOutputLine } from '@/core/terminal-output-processor';

import { attachNotice, parseAttachRouteParams } from './terminal-mode';
import { terminalShells, useContainerTerminal } from './use-container-terminal';

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });

const textSizes = [12, 14, 16, 18];
const terminalPadding = 12;

const shortcuts: { label: string; sequence: string }[] = [
	{ label: 'Tab', sequence: '\t' },
	{ label: 'Esc', sequence: '\u001b' },
	{ label: 'Ctrl+C', sequence: '\u0003' },
	{ label: 'Ctrl+D', sequence: '\u0004' },
	{ label: '↑', sequence: '\u001b[A' },
	{ label: '↓', sequence: '\u001b[B' }
];

const terminalLineKey = (line: TerminalOutputLine) => String(line.id);

export function ContainerTerminalScreen() {
	const router = useRouter();
	const accent = useAccentColor();
	const insets = useSafeAreaInsets();
	const params = useLocalSearchParams<{
		id?: string;
		envID?: string;
		title?: string;
		mode?: string;
		tty?: string;
		stdin?: string;
		once?: string;
	}>();
	const { id = '', envID = '0', title = '' } = params;
	const [attach] = useState(() => parseAttachRouteParams(params));
	const terminal = useContainerTerminal(envID, id, attach);
	const closeLabel = attach ? 'Detach' : 'Close';
	const [storedSize, setSize] = useStoredString(Keys.terminalFontSize, '12');
	const fontSize = textSizes.find((size) => String(size) === storedSize) ?? 12;
	const { fontScale } = useWindowDimensions();
	const sizeItems = textSizes.map((size) => ({
		id: `size-${size}`,
		title: `Text Size: ${size} pt`,
		selected: fontSize === size,
		onPress: () => setSize(String(size))
	}));
	const [viewport, setViewport] = useState({ width: 0, height: 0 });
	const shellItems = attach
		? []
		: terminalShells.map((shell) => ({
				id: shell,
				title: shell,
				selected: terminal.shell === shell,
				onPress: () => terminal.selectShell(shell)
			}));
	const [input, setInput] = useState('');
	const list = useRef<FlatList<TerminalOutputLine>>(null);
	const userIsScrolling = useRef(false);

	const keyboardHeight = useKeyboardState((state) => (state.isVisible ? state.height : 0));
	const root = useRef<ComponentRef<typeof View>>(null);
	const [bottomGap, setBottomGap] = useState(0);
	const measureBottomGap = () =>
		root.current?.measureInWindow((_x: number, y: number, _width: number, height: number) =>
			setBottomGap(Math.max(0, Dimensions.get('screen').height - (y + height)))
		);
	const homeIndicatorPadding = Math.max(0, insets.bottom - bottomGap);

	const keyboardOverlap = terminal.canSend
		? Math.max(0, keyboardHeight - bottomGap - homeIndicatorPadding)
		: homeIndicatorPadding;
	const resize = useEffectEvent(terminal.resize);
	useEffect(() => {
		const scaledSize = fontSize * fontScale;
		resize(
			Math.floor((viewport.width - terminalPadding * 2) / (scaledSize * 0.6)),
			Math.floor((viewport.height - keyboardOverlap - terminalPadding * 2) / (scaledSize * 1.2))
		);
	}, [viewport, keyboardOverlap, fontSize, fontScale]);

	const close = () => {
		void terminal.teardown().then(() => router.back());
	};

	const sendInput = () => {
		if (!terminal.isConnected) return;
		terminal.send(`${input}\n`);
		setInput('');
	};

	const observe = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
		const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
		terminal.follow.observe(
			contentOffset.y + layoutMeasurement.height >= contentSize.height - 28,
			userIsScrolling.current
		);
	};

	return (
		<>
			<Stack.Screen options={{ title }} />
			{Platform.OS === 'android' ? (
				<>
					<AndroidToolbar
						placement="left"
						items={[
							{ kind: 'button', id: 'close', icon: 'xmark', label: closeLabel, onPress: close }
						]}
					/>
					<AndroidToolbar
						items={[
							{
								kind: 'menu',
								id: 'options',
								icon: 'terminal',
								label: 'Terminal options',
								items: [
									...shellItems,
									...sizeItems,
									{
										id: 'copy',
										title: 'Copy All',
										disabled: terminal.outputLines.length === 0,
										onPress: () => void terminal.copyAllOutput()
									},
									{
										id: 'clear',
										title: 'Clear Output',
										destructive: true,
										onPress: terminal.clearOutput
									}
								]
							}
						]}
					/>
				</>
			) : (
				<>
					<AppToolbar placement="left" tintColor={accent}>
						<Stack.Toolbar.Button onPress={close}>{closeLabel}</Stack.Toolbar.Button>
					</AppToolbar>
					<AppToolbar placement="right" tintColor={accent}>
						<Stack.Toolbar.Menu icon="terminal" accessibilityLabel="Terminal options">
							{attach ? null : (
								<Stack.Toolbar.Menu inline title="Shell">
									{shellItems.map((item) => (
										<Stack.Toolbar.MenuAction
											key={item.id}
											isOn={item.selected}
											onPress={item.onPress}
										>
											{item.title}
										</Stack.Toolbar.MenuAction>
									))}
								</Stack.Toolbar.Menu>
							)}
							<Stack.Toolbar.Menu title="Text Size">
								{sizeItems.map((item) => (
									<Stack.Toolbar.MenuAction
										key={item.id}
										isOn={item.selected}
										onPress={item.onPress}
									>
										{item.title}
									</Stack.Toolbar.MenuAction>
								))}
							</Stack.Toolbar.Menu>
							<Stack.Toolbar.MenuAction
								icon="doc.on.doc"
								disabled={terminal.outputLines.length === 0}
								onPress={() => void terminal.copyAllOutput()}
							>
								Copy All
							</Stack.Toolbar.MenuAction>
							<Stack.Toolbar.MenuAction icon="trash" destructive onPress={terminal.clearOutput}>
								Clear Output
							</Stack.Toolbar.MenuAction>
						</Stack.Toolbar.Menu>
					</AppToolbar>
				</>
			)}
			<View
				ref={root}
				onLayout={measureBottomGap}
				style={{ flex: 1, backgroundColor: colors.systemBackground }}
			>
				{attach ? (
					<View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
						<StandaloneErrorBanner message={attachNotice(attach)} severity="warning" />
					</View>
				) : null}
				{terminal.connectError ? (
					<View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
						<StandaloneErrorBanner
							message={terminal.connectError}
							severity="warning"
							retry={terminal.connect}
						/>
					</View>
				) : null}
				<FlatList
					ref={list}
					data={terminal.outputLines}
					keyExtractor={terminalLineKey}
					renderItem={({ item }) => (
						<Text selectable style={[styles.line, { fontSize }]}>
							{item.text || ' '}
						</Text>
					)}
					initialNumToRender={40}
					maxToRenderPerBatch={60}
					windowSize={11}
					ListEmptyComponent={
						terminal.isConnecting ? (
							<Text style={[styles.line, { color: colors.secondaryLabel }]}>
								{attach ? 'Attaching to main process…' : `Connecting to ${terminal.shell}…`}
							</Text>
						) : undefined
					}
					contentContainerStyle={{
						padding: 12,
						paddingBottom: terminalPadding + keyboardOverlap
					}}
					style={{ flex: 1 }}
					onLayout={(event) => {
						const { width, height } = event.nativeEvent.layout;
						setViewport({ width, height });
					}}
					onScrollBeginDrag={() => {
						userIsScrolling.current = true;
					}}
					onMomentumScrollEnd={() => {
						userIsScrolling.current = false;
					}}
					onScrollEndDrag={(event) => {
						if ((event.nativeEvent.velocity?.y ?? 0) === 0) userIsScrolling.current = false;
					}}
					onScroll={observe}
					scrollEventThrottle={32}
					onContentSizeChange={() => {
						if (terminal.follow.isFollowing) list.current?.scrollToEnd({ animated: false });
					}}
				/>
				{terminal.canSend ? (
					<KeyboardStickyView offset={{ closed: 0, opened: bottomGap + homeIndicatorPadding }}>
						<View style={[styles.inputBar, { paddingBottom: 6 + homeIndicatorPadding }]}>
							{terminal.rawInput ? (
								<ScrollView
									horizontal
									showsHorizontalScrollIndicator={false}
									contentContainerStyle={{ gap: 8, paddingHorizontal: 4 }}
								>
									{shortcuts.map((shortcut) => (
										<Pressable
											key={shortcut.label}
											accessibilityLabel={
												shortcut.label === '↑'
													? 'Up arrow'
													: shortcut.label === '↓'
														? 'Down arrow'
														: shortcut.label
											}
											disabled={!terminal.isConnected}
											onPress={() => {
												lightHaptic();
												terminal.send(shortcut.sequence);
											}}
											accessibilityRole="button"
											style={[styles.shortcut, { opacity: terminal.isConnected ? 1 : 0.5 }]}
										>
											<Text style={{ fontFamily: mono, fontSize: 12, color: colors.label }}>
												{shortcut.label}
											</Text>
										</Pressable>
									))}
								</ScrollView>
							) : null}
							<View style={styles.field}>
								<Text
									style={{
										fontFamily: mono,
										fontWeight: '700',
										fontSize: 17,
										color: colors.secondaryLabel
									}}
								>
									$
								</Text>
								<TextInput
									value={input}
									onChangeText={setInput}
									placeholder="command"
									placeholderTextColor={colors.tertiaryLabel}
									autoCapitalize="none"
									autoCorrect={false}
									autoFocus
									returnKeyType="send"
									submitBehavior="submit"
									onSubmitEditing={sendInput}
									style={{
										flex: 1,
										fontFamily: mono,
										fontSize: 17,
										color: colors.label,
										paddingVertical: 0
									}}
								/>
								<Pressable
									onPress={sendInput}
									disabled={!terminal.isConnected || input === ''}
									accessibilityRole="button"
									accessibilityLabel="Send"
									style={styles.send}
								>
									<Icon
										name="arrow.up.circle.fill"
										size={26}
										color={input === '' || !terminal.isConnected ? colors.secondaryLabel : accent}
									/>
								</Pressable>
							</View>
						</View>
					</KeyboardStickyView>
				) : null}
			</View>
		</>
	);
}

const styles = StyleSheet.create({
	line: { fontFamily: mono, fontSize: 12, color: colors.label },
	inputBar: {
		gap: 10,
		paddingHorizontal: 12,
		paddingTop: 10,
		backgroundColor: colors.secondarySystemBackground,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.separator
	},
	send: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
	shortcut: {
		minWidth: 48,
		minHeight: 48,
		alignItems: 'center',
		justifyContent: 'center',
		paddingVertical: 6,
		paddingHorizontal: 12,
		borderRadius: 999,
		backgroundColor: colors.tertiarySystemGroupedBackground
	},
	field: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingLeft: 12,
		borderRadius: Radius.nested,
		borderCurve: 'continuous',
		backgroundColor: colors.tertiarySystemGroupedBackground
	}
});
