import {
	Button,
	LabeledContent,
	Picker,
	SecureField,
	Stepper,
	Text,
	TextField,
	VStack,
	HStack,
	type TextFieldRef
} from '@expo/ui/swift-ui';
import {
	accessibilityHidden,
	accessibilityLabel,
	autocorrectionDisabled as autocorrectionDisabledModifier,
	buttonStyle,
	disabled as disabledModifier,
	fixedSize,
	font,
	foregroundStyle,
	frame,
	keyboardType as keyboardTypeModifier,
	labelsHidden,
	lineLimit as lineLimitModifier,
	multilineTextAlignment,
	padding,
	pickerStyle,
	tag,
	tint,
	textContentType as textContentTypeModifier,
	textFieldStyle,
	textInputAutocapitalization,
	textSelection,
	type ModifierConfig
} from '@expo/ui/swift-ui/modifiers';
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { colors } from '@/theme/colors';
import {
	boundedNumber,
	resolvedLayout,
	stepperRange,
	type FormNumberFieldProps,
	type FormPickerProps,
	type FormSecureFieldProps,
	type FormTextFieldProps,
	type FormValueRowProps
} from './form-fields.types';
import { useSyncedNativeText } from './synced-native-text';

function HelperCaption({ helper }: { helper?: string }) {
	if (!helper) return null;
	return (
		<Text
			modifiers={[
				font({ textStyle: 'caption' }),
				foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
				frame({ maxWidth: Infinity, alignment: 'leading' })
			]}
		>
			{helper}
		</Text>
	);
}

const numberFieldWidth = 92;
const stepperWidth = 94;

const bodyFont = (monospaced?: boolean) =>
	font({ textStyle: 'body', design: monospaced ? 'monospaced' : 'default' });

export function FormTextField(props: FormTextFieldProps) {
	const {
		title,
		placeholder,
		text,
		onChangeText,
		keyboardType = 'default',
		textContentType,
		autocapitalization = 'sentences',
		autocorrectionDisabled = false,
		axis = 'horizontal',
		lineLimit,
		monospaced,
		helper,
		disabled = false
	} = props;
	const { state, onTextChange } = useSyncedNativeText(text, onChangeText);
	const valueColor = disabled ? ({ type: 'hierarchical', style: 'secondary' } as const) : 'primary';
	const inputModifiers: ModifierConfig[] = [
		foregroundStyle(valueColor),
		keyboardTypeModifier(keyboardType),
		...(textContentType ? [textContentTypeModifier(textContentType)] : []),
		textInputAutocapitalization(autocapitalization),
		autocorrectionDisabledModifier(autocorrectionDisabled),
		bodyFont(monospaced),
		disabledModifier(disabled)
	];

	if (resolvedLayout(props) === 'inline') {
		return (
			<VStack alignment="trailing" spacing={4}>
				<LabeledContent label={title}>
					<TextField
						text={state}
						placeholder={placeholder}
						onTextChange={onTextChange}
						modifiers={[multilineTextAlignment('trailing'), ...inputModifiers]}
					/>
				</LabeledContent>
				<HelperCaption helper={helper} />
			</VStack>
		);
	}
	return (
		<VStack alignment="leading" spacing={6} modifiers={[padding({ vertical: 3 })]}>
			<Text
				modifiers={[
					font({ textStyle: 'caption', weight: 'semibold' }),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' })
				]}
			>
				{title}
			</Text>
			<TextField
				text={state}
				placeholder={placeholder}
				axis={axis}
				onTextChange={onTextChange}
				modifiers={[
					...inputModifiers,
					accessibilityLabel(title),
					...(lineLimit ? [lineLimitModifier(lineLimit)] : [])
				]}
			/>
			<HelperCaption helper={helper} />
		</VStack>
	);
}

export function FormSecureField({
	title,
	placeholder,
	text,
	onChangeText,
	textContentType,
	helper,
	disabled = false
}: FormSecureFieldProps) {
	const { state, onTextChange } = useSyncedNativeText(text, onChangeText);
	return (
		<VStack alignment="trailing" spacing={4}>
			<LabeledContent label={title}>
				<SecureField
					text={state}
					placeholder={placeholder}
					onTextChange={onTextChange}
					modifiers={[
						multilineTextAlignment('trailing'),
						foregroundStyle(disabled ? { type: 'hierarchical', style: 'secondary' } : 'primary'),
						...(textContentType ? [textContentTypeModifier(textContentType)] : []),
						disabledModifier(disabled)
					]}
				/>
			</LabeledContent>
			<HelperCaption helper={helper} />
		</VStack>
	);
}

export function FormNumberField({
	title,
	placeholder,
	text,
	onChangeText,
	minValue,
	maxValue,
	helper,
	disabled = false
}: FormNumberFieldProps) {
	const { state, onTextChange } = useSyncedNativeText(text, onChangeText);
	const field = useRef<TextFieldRef>(null);
	const [isFocused, setIsFocused] = useState(false);
	const { fontScale } = useWindowDimensions();
	const range = stepperRange(minValue, maxValue);
	useEffect(() => {
		if (!isFocused && state.get() !== text) state.set(text);
	}, [isFocused, state, text]);
	const done = isFocused ? (
		<Button
			label="Done"
			onPress={() => void field.current?.blur().catch(() => {})}
			modifiers={[buttonStyle('bordered'), fixedSize()]}
		/>
	) : null;
	return (
		<VStack alignment="trailing" spacing={4}>
			<HStack spacing={8}>
				<Text
					modifiers={[
						frame({ maxWidth: Infinity, alignment: 'leading' }),
						fixedSize({ horizontal: false, vertical: true }),
						accessibilityHidden(true)
					]}
				>
					{title}
				</Text>
				{range ? null : done}
				<TextField
					ref={field}
					text={state}
					placeholder={placeholder}
					onTextChange={onTextChange}
					onFocusChange={setIsFocused}
					modifiers={[
						textFieldStyle('roundedBorder'),
						multilineTextAlignment('trailing'),
						keyboardTypeModifier('numeric'),
						foregroundStyle(disabled ? { type: 'hierarchical', style: 'secondary' } : 'primary'),
						frame({ width: numberFieldWidth * Math.max(fontScale, 1) }),
						accessibilityLabel(title),
						disabledModifier(disabled)
					]}
				/>
				{range ? (
					<HStack modifiers={[frame({ width: stepperWidth, alignment: 'trailing' })]}>
						{done ?? (
							<Stepper
								label={title}
								value={boundedNumber(text, range.min, range.max)}
								min={range.min}
								max={range.max}
								onValueChange={(value) => onChangeText(String(value))}
								modifiers={[labelsHidden(), fixedSize(), disabledModifier(disabled)]}
							/>
						)}
					</HStack>
				) : null}
			</HStack>
			<HelperCaption helper={helper} />
		</VStack>
	);
}

export function FormValueRow({
	title,
	value,
	helper,
	monospaced,
	layout = 'inline'
}: FormValueRowProps) {
	if (layout === 'stacked')
		return (
			<VStack alignment="leading" spacing={6} modifiers={[padding({ vertical: 3 })]}>
				<Text
					modifiers={[
						font({ textStyle: 'caption', weight: 'semibold' }),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				>
					{title}
				</Text>
				<Text
					modifiers={[
						bodyFont(monospaced),
						fixedSize({ horizontal: false, vertical: true }),
						textSelection(true)
					]}
				>
					{value}
				</Text>
				<HelperCaption helper={helper} />
			</VStack>
		);
	return (
		<VStack alignment="trailing" spacing={4}>
			<LabeledContent label={title}>
				<Text
					modifiers={[
						bodyFont(monospaced),
						multilineTextAlignment('trailing'),
						textSelection(true)
					]}
				>
					{value}
				</Text>
			</LabeledContent>
			<HelperCaption helper={helper} />
		</VStack>
	);
}

export function FormPicker<Value extends string | number>({
	title,
	selection,
	onSelectionChange,
	options,
	helper
}: FormPickerProps<Value>) {
	const picker = (
		<Picker
			label={title}
			selection={selection}
			onSelectionChange={onSelectionChange}
			modifiers={[pickerStyle('menu'), tint(colors.secondaryLabel)]}
		>
			{options.map((option) => (
				<Text key={String(option.value)} modifiers={[tag(option.value)]}>
					{option.label}
				</Text>
			))}
		</Picker>
	);
	if (!helper) return picker;
	return (
		<VStack alignment="leading" spacing={4}>
			{picker}
			<HelperCaption helper={helper} />
		</VStack>
	);
}
