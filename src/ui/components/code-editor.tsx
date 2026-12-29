import {
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type ComponentRef
} from 'react';
import {
	InputAccessoryView,
	Keyboard,
	Platform,
	Pressable,
	ScrollView,
	Text,
	TextInput,
	View,
	type TextInputSelectionChangeEvent
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { countLeading } from '@/features/compose/model/compose-text';
import { lineColumnToOffset } from '@/features/compose/model/yaml-syntax';
import { colors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';

import { useIsDark } from './accessibility';
import { monoFamily } from './type-scale';

export type CodeEditorLanguage = 'yaml' | 'env' | 'plaintext';

export type CodeEditorJumpTarget = {
	line: number;
	column?: number;
	token: number;
};

export type CodeEditorProps = {
	text: string;
	onChangeText?: (text: string) => void;
	language?: CodeEditorLanguage;
	readOnly?: boolean;
	accessibilityLabel?: string;
	jumpTo?: CodeEditorJumpTarget;
};

export { lineColumnToOffset };

const noop = () => {};

type RGB = [number, number, number];
const hex = ([r, g, b]: RGB) =>
	`#${[r, g, b]
		.map((v) =>
			Math.round(v * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;
const adaptive = (dark: RGB, light: RGB) => ({ dark: hex(dark), light: hex(light) });

const palette = {
	key: adaptive([0.5, 0.82, 1.0], [0.05, 0.4, 0.78]),
	comment: adaptive([0.47, 0.72, 0.47], [0.2, 0.55, 0.2]),
	string: adaptive([0.98, 0.75, 0.5], [0.75, 0.35, 0.05]),
	number: adaptive([0.82, 0.65, 1.0], [0.5, 0.2, 0.8]),
	bool: adaptive([1.0, 0.6, 0.6], [0.78, 0.1, 0.1]),
	anchor: adaptive([1.0, 0.87, 0.45], [0.7, 0.5, 0.0])
};

type ColorName = keyof typeof palette;
type Rule = { pattern: RegExp; group: number; color: ColorName };

const yamlRules: Rule[] = [
	{ pattern: /^(\s*)([\w\-./]+)(?=\s*:)/gm, group: 2, color: 'key' },
	{ pattern: /'[^'\n]*'/g, group: 0, color: 'string' },
	{ pattern: /"[^"\n]*"/g, group: 0, color: 'string' },
	{ pattern: /:\s(\d+\.?\d*)\b/g, group: 1, color: 'number' },
	{ pattern: /:\s(true|false|yes|no|null|~|True|False|Yes|No|Null)\b/g, group: 1, color: 'bool' },
	{ pattern: /[&*][\w-]+/g, group: 0, color: 'anchor' },
	{ pattern: /#.*$/gm, group: 0, color: 'comment' }
];

const envRules: Rule[] = [
	{ pattern: /^[A-Z_][A-Z0-9_]*(?==)/gm, group: 0, color: 'key' },
	{ pattern: /=(.*)$/gm, group: 1, color: 'string' },
	{ pattern: /#.*$/gm, group: 0, color: 'comment' }
];

const editorFont = Platform.select({ ios: 'Menlo', default: monoFamily });

const editorTextStyle = {
	fontFamily: editorFont,
	fontSize: 13.5
};

const editorPadding = {
	paddingTop: 12,
	paddingLeft: Platform.OS === 'ios' ? 13 : 8,
	paddingRight: Platform.OS === 'ios' ? 13 : 8,
	paddingBottom: 32
};

const maximumHighlightedLength = 120_000;
const maximumEditableHighlightedLength = 20_000;

type Span = { text: string; color?: ColorName };

function highlight(text: string, language: CodeEditorLanguage): Span[] {
	if (language === 'plaintext' || text.length > maximumHighlightedLength) return [{ text }];
	const rules = language === 'yaml' ? yamlRules : envRules;
	const marks: (ColorName | undefined)[] = Array.from({ length: text.length });
	for (const rule of rules) {
		rule.pattern.lastIndex = 0;
		for (const match of text.matchAll(rule.pattern)) {
			const value = match[rule.group];
			if (value === undefined || value === '') continue;
			const offset = rule.group === 0 ? 0 : match[0].indexOf(value);
			const start = (match.index ?? 0) + offset;
			for (let i = start; i < start + value.length; i++) marks[i] = rule.color;
		}
	}
	const spans: Span[] = [];
	let start = 0;
	for (let i = 1; i <= text.length; i++) {
		if (i === text.length || marks[i] !== marks[start]) {
			spans.push({ text: text.slice(start, i), color: marks[start] });
			start = i;
		}
	}
	return spans;
}

type Selection = { start: number; end: number };

function jumpSelection(text: string, jump: CodeEditorJumpTarget): Selection {
	const offset = lineColumnToOffset(text, jump.line, jump.column);
	return { start: offset, end: offset };
}

function autoIndent(
	previous: string,
	next: string,
	selection: Selection
): { text: string; cursor: number } | undefined {
	if (next.length !== previous.length + 1 - (selection.end - selection.start)) return undefined;
	const insertAt = selection.start;
	if (next[insertAt] !== '\n') return undefined;
	if (next.slice(0, insertAt) !== previous.slice(0, insertAt)) return undefined;
	const lineStart = previous.lastIndexOf('\n', insertAt - 1) + 1;
	const line = previous.slice(lineStart, insertAt);
	const indent = line.slice(0, countLeading(line, ' '));
	const trimmed = line.trim();
	const extra =
		trimmed.endsWith(':') ||
		trimmed === '-' ||
		trimmed.endsWith('|-') ||
		trimmed.endsWith('|') ||
		trimmed.endsWith('>')
			? '  '
			: '';
	if (indent === '' && extra === '') return undefined;
	const insertion = `\n${indent}${extra}`;
	return {
		text: previous.slice(0, insertAt) + insertion + previous.slice(selection.end),
		cursor: insertAt + insertion.length
	};
}

type QuickKey =
	| { label: string; kind: 'insert'; insertion: string; cursorOffset?: number }
	| { label: string; kind: 'outdent' | 'listItem' };

const quoteKey: QuickKey = { label: '“”', kind: 'insert', insertion: '""', cursorOffset: 1 };
const hashKey: QuickKey = { label: '#', kind: 'insert', insertion: '# ' };

function quickKeysFor(language: CodeEditorLanguage): QuickKey[] {
	switch (language) {
		case 'yaml':
			return [
				{ label: '⇥', kind: 'insert', insertion: '  ' },
				{ label: '⇤', kind: 'outdent' },
				{ label: ':', kind: 'insert', insertion: ': ' },
				{ label: '-', kind: 'listItem' },
				{ label: '|', kind: 'insert', insertion: ' |' },
				quoteKey,
				hashKey
			];
		case 'env':
			return [{ label: '=', kind: 'insert', insertion: '=' }, quoteKey, hashKey];
		case 'plaintext':
			return [quoteKey, hashKey];
	}
}

export function CodeEditor({
	text,
	onChangeText = noop,
	language = 'yaml',
	readOnly = false,
	accessibilityLabel,
	jumpTo
}: CodeEditorProps) {
	const isDark = useIsDark();
	const accessoryID = useId();
	const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
	const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
	const latestTextRef = useRef(text);
	const [mountJump] = useState(() =>
		jumpTo && !readOnly
			? { token: jumpTo.token, selection: jumpSelection(text, jumpTo) }
			: undefined
	);
	const selectionRef = useRef<Selection>(mountJump?.selection ?? { start: 0, end: 0 });
	const focusedRef = useRef(false);
	const pendingFocusSelectionRef = useRef<Selection | undefined>(mountJump?.selection);
	const revealedSelectionRef = useRef<Selection | undefined>(mountJump?.selection);
	const lastJumpTokenRef = useRef<number | undefined>(mountJump?.token);
	const [pendingSelection, setPendingSelection] = useState<Selection | undefined>(
		mountJump?.selection
	);
	const [focused, setFocused] = useState(false);
	const highlightLanguage =
		!readOnly && text.length > maximumEditableHighlightedLength ? 'plaintext' : language;
	const spans = useMemo(() => highlight(text, highlightLanguage), [text, highlightLanguage]);

	useLayoutEffect(() => {
		latestTextRef.current = text;
	});

	useEffect(() => {
		if (!jumpTo || jumpTo.token === lastJumpTokenRef.current) return;
		lastJumpTokenRef.current = jumpTo.token;
		if (readOnly) {
			scrollRef.current?.scrollTo({ y: Math.max(0, (jumpTo.line - 1) * 18), animated: true });
			return;
		}
		const next = jumpSelection(latestTextRef.current, jumpTo);
		selectionRef.current = next;
		revealedSelectionRef.current = next;
		setPendingSelection(next);
		inputRef.current?.setSelection(next.start, next.end);
		if (!focusedRef.current) {
			pendingFocusSelectionRef.current = next;
			inputRef.current?.focus();
		}
	}, [jumpTo, readOnly]);

	const replaceSelection = (insertion: string, cursorOffset?: number) => {
		const { start, end } = selectionRef.current;
		const next = text.slice(0, start) + insertion + text.slice(end);
		const cursor = start + (cursorOffset === undefined ? insertion.length : cursorOffset);
		selectionRef.current = { start: cursor, end: cursor };
		setPendingSelection({ start: cursor, end: cursor });
		onChangeText(next);
	};

	const outdent = () => {
		const { start } = selectionRef.current;
		const lineStart = text.lastIndexOf('\n', start - 1) + 1;
		if (!text.startsWith('  ', lineStart)) return;
		const next = text.slice(0, lineStart) + text.slice(lineStart + 2);
		const cursor = Math.max(start - 2, lineStart);
		selectionRef.current = { start: cursor, end: cursor };
		setPendingSelection({ start: cursor, end: cursor });
		onChangeText(next);
	};

	const insertListItem = () => {
		const { start } = selectionRef.current;
		const lineStart = text.lastIndexOf('\n', start - 1) + 1;
		const lineText = text.slice(lineStart, start);
		const indent = lineText.slice(0, countLeading(lineText, ' '));
		replaceSelection(lineText.trim() === '' ? '- ' : `\n${indent}- `);
	};

	const runQuickKey = (key: QuickKey) => {
		revealedSelectionRef.current = undefined;
		switch (key.kind) {
			case 'insert':
				replaceSelection(key.insertion, key.cursorOffset);
				break;
			case 'outdent':
				outdent();
				break;
			case 'listItem':
				insertListItem();
				break;
		}
	};

	const keys = quickKeysFor(language);

	const quickKeys = (
		<View
			style={{
				height: 48,
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.secondarySystemBackground
			}}
		>
			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				keyboardShouldPersistTaps="always"
				contentContainerStyle={{ gap: 8, paddingHorizontal: 10 }}
			>
				{keys.map((key) => (
					<Pressable
						key={key.label}
						onPress={() => runQuickKey(key)}
						accessibilityRole="button"
						accessibilityLabel={
							key.kind === 'outdent'
								? 'Outdent'
								: key.kind === 'listItem'
									? 'Insert list item'
									: key.label === '⇥'
										? 'Indent'
										: key.label
						}
						style={{
							minWidth: 44,
							minHeight: 44,
							alignItems: 'center',
							justifyContent: 'center',
							paddingHorizontal: 8,
							borderRadius: Radius.nested,
							borderCurve: 'continuous',
							backgroundColor: '#7676801F'
						}}
					>
						<Text
							style={{
								fontFamily: editorFont,
								fontSize: 16,
								fontWeight: '500',
								color: colors.label
							}}
						>
							{key.label}
						</Text>
					</Pressable>
				))}
			</ScrollView>
			<Pressable
				onPress={() => Keyboard.dismiss()}
				accessibilityRole="button"
				accessibilityLabel="Dismiss Keyboard"
				style={{
					width: 44,
					height: 44,
					alignItems: 'center',
					justifyContent: 'center',
					marginRight: 8
				}}
			>
				<Icon name="keyboard.chevron.compact.down" size={18} color={colors.secondaryLabel} />
			</Pressable>
		</View>
	);

	const highlighted = (
		<Text>
			{spans.map((span, index) => (
				<Text
					key={index}
					style={span.color ? { color: palette[span.color][isDark ? 'dark' : 'light'] } : undefined}
				>
					{span.text}
				</Text>
			))}
		</Text>
	);

	if (readOnly) {
		return (
			<View style={{ flex: 1 }}>
				<ScrollView
					ref={scrollRef}
					style={{ flex: 1 }}
					contentContainerStyle={editorPadding}
					accessibilityLabel={accessibilityLabel}
				>
					<Text selectable style={{ ...editorTextStyle, color: colors.label }}>
						{highlighted}
					</Text>
				</ScrollView>
			</View>
		);
	}

	const editor = (
		<>
			<TextInput
				ref={inputRef}
				autoFocus={mountJump !== undefined}
				multiline
				autoCapitalize="none"
				autoCorrect={false}
				spellCheck={false}
				smartInsertDelete={false}
				autoComplete="off"
				textAlignVertical="top"
				scrollEnabled
				accessibilityLabel={accessibilityLabel}
				inputAccessoryViewID={Platform.OS === 'ios' ? accessoryID : undefined}
				selection={pendingSelection}
				onLayout={() => {
					const revealed = revealedSelectionRef.current;
					if (revealed) inputRef.current?.setSelection(revealed.start, revealed.end);
				}}
				onTouchStart={() => {
					revealedSelectionRef.current = undefined;
				}}
				onFocus={() => {
					focusedRef.current = true;
					setFocused(true);
					const pending = pendingFocusSelectionRef.current;
					if (pending) {
						pendingFocusSelectionRef.current = undefined;
						selectionRef.current = pending;
						setPendingSelection(pending);
					}
				}}
				onBlur={() => {
					focusedRef.current = false;
					revealedSelectionRef.current = undefined;
					setFocused(false);
				}}
				onSelectionChange={(event: TextInputSelectionChangeEvent) => {
					const { selection } = event.nativeEvent;
					selectionRef.current = selection;
					if (
						!pendingFocusSelectionRef.current &&
						revealedSelectionRef.current?.start !== selection.start
					) {
						revealedSelectionRef.current = undefined;
					}
					if (pendingSelection && !pendingFocusSelectionRef.current) setPendingSelection(undefined);
				}}
				onChangeText={(next) => {
					revealedSelectionRef.current = undefined;
					if (language === 'yaml') {
						const indented = autoIndent(text, next, selectionRef.current);
						if (indented) {
							selectionRef.current = { start: indented.cursor, end: indented.cursor };
							setPendingSelection({ start: indented.cursor, end: indented.cursor });
							onChangeText(indented.text);
							return;
						}
					}
					onChangeText(next);
				}}
				style={{
					flex: 1,
					fontFamily: editorFont,
					fontSize: 13.5,
					color: colors.label,
					paddingTop: 12,
					paddingLeft: Platform.OS === 'ios' ? 13 : 8,
					paddingRight: Platform.OS === 'ios' ? 13 : 8,
					paddingBottom: 32
				}}
			>
				{highlighted}
			</TextInput>
			{Platform.OS === 'ios' ? (
				<InputAccessoryView nativeID={accessoryID}>{quickKeys}</InputAccessoryView>
			) : null}
			{Platform.OS === 'android' && focused ? quickKeys : null}
		</>
	);

	if (Platform.OS === 'android') {
		return (
			<KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
				{editor}
			</KeyboardAvoidingView>
		);
	}

	return <View style={{ flex: 1 }}>{editor}</View>;
}
