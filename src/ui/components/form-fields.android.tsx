import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
	Pressable,
	Text,
	TextInput,
	View,
	type KeyboardTypeOptions,
	type TextInputProps
} from 'react-native';

import { colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { MaterialMenu } from '@/ui/material/menu.android';

import {
	adjustNumber,
	resolvedLayout,
	stepperRange,
	type FormKeyboardType,
	type FormNumberFieldProps,
	type FormPickerProps,
	type FormSecureFieldProps,
	type FormTextFieldProps,
	type FormValueRowProps
} from './form-fields.types';
import { m3 } from './material-colors';
import { m3Type, monoFamily } from './type-scale';

const keyboard: Record<FormKeyboardType, KeyboardTypeOptions> = {
	default: 'default',
	'email-address': 'email-address',
	numeric: 'number-pad',
	'phone-pad': 'phone-pad',
	url: 'url',
	'decimal-pad': 'decimal-pad',
	'ascii-capable': 'ascii-capable',
	'numbers-and-punctuation': 'numbers-and-punctuation'
};

const autoComplete: Record<string, TextInputProps['autoComplete']> = {
	URL: 'url',
	username: 'username',
	password: 'password',
	newPassword: 'new-password',
	emailAddress: 'email',
	oneTimeCode: 'sms-otp',
	name: 'name'
};

function Helper({ helper }: { helper?: string }) {
	if (!helper) return null;
	return (
		<Text
			style={[
				m3Type.bodySmall,
				{ color: colors.secondaryLabel, paddingHorizontal: 16, paddingBottom: 8 }
			]}
		>
			{helper}
		</Text>
	);
}

function InlineRow({
	title,
	wrapsTitle = false,
	children
}: {
	title: string;
	wrapsTitle?: boolean;
	children: ReactNode;
}) {
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				minHeight: 56,
				paddingHorizontal: 16,
				gap: 16
			}}
		>
			<Text style={[m3Type.bodyLarge, { color: colors.label }, wrapsTitle && { flex: 1 }]}>
				{title}
			</Text>
			<View style={[{ alignItems: 'flex-end' }, !wrapsTitle && { flex: 1 }]}>{children}</View>
		</View>
	);
}

export function FormTextField(props: FormTextFieldProps) {
	const {
		title,
		placeholder,
		text,
		onChangeText,
		keyboardType = 'default',
		textContentType,
		autocapitalization = 'sentences',
		autocorrectionDisabled,
		axis,
		lineLimit,
		monospaced,
		helper,
		disabled = false
	} = props;
	const common: TextInputProps = {
		accessibilityLabel: title,
		value: text,
		onChangeText,
		placeholder,
		placeholderTextColor: colors.tertiaryLabel as string,
		keyboardType: keyboard[keyboardType],
		autoComplete: textContentType ? autoComplete[textContentType] : undefined,
		autoCapitalize: autocapitalization === 'never' ? 'none' : autocapitalization,
		autoCorrect: !autocorrectionDisabled,
		editable: !disabled
	};
	const fontStyle = [
		m3Type.bodyLarge,
		{ color: disabled ? colors.secondaryLabel : colors.label },
		monospaced && { fontFamily: monoFamily }
	];

	if (resolvedLayout(props) === 'inline') {
		return (
			<View>
				<InlineRow title={title}>
					<TextInput {...common} style={[fontStyle, { textAlign: 'right', minWidth: 120 }]} />
				</InlineRow>
				<Helper helper={helper} />
			</View>
		);
	}
	return (
		<View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 4 }}>
			<Text style={[m3Type.labelMedium, { color: colors.secondaryLabel }]}>{title}</Text>
			<TextInput
				{...common}
				multiline={axis === 'vertical' || lineLimit !== undefined}
				numberOfLines={lineLimit?.min}
				style={[
					fontStyle,
					{
						borderWidth: 1,
						borderColor: m3.outline,
						borderRadius: 4,
						paddingHorizontal: 16,
						paddingVertical: 12,
						minHeight: 56,
						textAlignVertical: 'top',
						maxHeight: lineLimit ? lineLimit.max * 24 + 24 : undefined
					}
				]}
			/>
			{helper ? (
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{helper}</Text>
			) : null}
		</View>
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
	return (
		<View>
			<InlineRow title={title}>
				<TextInput
					accessibilityLabel={title}
					value={text}
					onChangeText={onChangeText}
					placeholder={placeholder}
					placeholderTextColor={colors.tertiaryLabel as string}
					secureTextEntry
					autoComplete={textContentType ? autoComplete[textContentType] : undefined}
					editable={!disabled}
					style={[
						m3Type.bodyLarge,
						{
							textAlign: 'right',
							minWidth: 120,
							color: disabled ? colors.secondaryLabel : colors.label
						}
					]}
				/>
			</InlineRow>
			<Helper helper={helper} />
		</View>
	);
}

const stepRepeatInterval = 100;

function StepButton({
	icon,
	label,
	disabled,
	onStep
}: {
	icon: string;
	label: string;
	disabled: boolean;
	onStep: () => void;
}) {
	const [isHeld, setIsHeld] = useState(false);
	const repeatStep = useEffectEvent(onStep);
	useEffect(() => {
		if (!isHeld) return;
		const timer = setInterval(() => repeatStep(), stepRepeatInterval);
		return () => clearInterval(timer);
	}, [isHeld]);
	return (
		<Pressable
			onPress={onStep}
			onLongPress={() => {
				onStep();
				setIsHeld(true);
			}}
			onPressOut={() => setIsHeld(false)}
			disabled={disabled}
			accessibilityRole="button"
			accessibilityLabel={label}
			android_ripple={{ color: colors.separator as string, borderless: true, radius: 20 }}
			style={{
				width: 48,
				height: 48,
				alignItems: 'center',
				justifyContent: 'center',
				opacity: disabled ? 0.38 : 1
			}}
		>
			<Icon name={icon} size={20} color={m3.onSurfaceVariant} />
		</Pressable>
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
	const range = stepperRange(minValue, maxValue);
	return (
		<View>
			<InlineRow title={title} wrapsTitle>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
					<TextInput
						accessibilityLabel={title}
						value={text}
						onChangeText={onChangeText}
						placeholder={placeholder}
						placeholderTextColor={colors.tertiaryLabel as string}
						keyboardType="number-pad"
						editable={!disabled}
						style={[
							m3Type.bodyLarge,
							{
								textAlign: 'right',
								minWidth: 96,
								minHeight: 48,
								borderWidth: 1,
								borderColor: m3.outline,
								borderRadius: 4,
								paddingHorizontal: 12,
								paddingVertical: 8,
								color: disabled ? colors.secondaryLabel : colors.label
							}
						]}
					/>
					{range ? (
						<>
							<StepButton
								icon="minus"
								label={`Decrease ${title}`}
								disabled={disabled}
								onStep={() => onChangeText(adjustNumber(text, -1, range.min, range.max))}
							/>
							<StepButton
								icon="plus"
								label={`Increase ${title}`}
								disabled={disabled}
								onStep={() => onChangeText(adjustNumber(text, 1, range.min, range.max))}
							/>
						</>
					) : null}
				</View>
			</InlineRow>
			<Helper helper={helper} />
		</View>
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
			<View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 4 }}>
				<Text style={[m3Type.labelMedium, { color: colors.secondaryLabel }]}>{title}</Text>
				<Text
					selectable
					style={[
						m3Type.bodyLarge,
						{ color: colors.label },
						monospaced && { fontFamily: monoFamily }
					]}
				>
					{value}
				</Text>
				{helper ? (
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{helper}</Text>
				) : null}
			</View>
		);
	return (
		<View>
			<InlineRow title={title}>
				<Text
					selectable
					style={[
						m3Type.bodyLarge,
						{ color: colors.secondaryLabel, textAlign: 'right' },
						monospaced && { fontFamily: monoFamily }
					]}
				>
					{value}
				</Text>
			</InlineRow>
			<Helper helper={helper} />
		</View>
	);
}

export function FormPicker<Value extends string | number>({
	title,
	selection,
	onSelectionChange,
	options,
	helper
}: FormPickerProps<Value>) {
	const [expanded, setExpanded] = useState(false);
	const current = options.find((o) => o.value === selection);
	return (
		<View>
			<Pressable
				onPress={() => setExpanded(true)}
				accessibilityRole="button"
				accessibilityValue={{ text: current?.label }}
				android_ripple={{ color: colors.separator as string }}
			>
				<InlineRow title={title}>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
						<Text style={[m3Type.bodyLarge, { color: colors.secondaryLabel, flexShrink: 1 }]}>
							{current?.label ?? ''}
						</Text>
						<Icon name="chevron.up.chevron.down" size={24} color={colors.secondaryLabel} />
					</View>
				</InlineRow>
			</Pressable>
			<MaterialMenu
				expanded={expanded}
				onDismiss={() => setExpanded(false)}
				style={{ right: 16 }}
				groups={[
					options.map((option) => ({
						id: String(option.value),
						title: option.label,
						selected: option.value === selection,
						onPress: () => onSelectionChange(option.value)
					}))
				]}
			/>
			<Helper helper={helper} />
		</View>
	);
}
