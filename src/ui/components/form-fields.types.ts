export type FormFieldLayout = 'automatic' | 'inline' | 'stacked';

export type FormKeyboardType =
	| 'default'
	| 'email-address'
	| 'numeric'
	| 'phone-pad'
	| 'url'
	| 'decimal-pad'
	| 'ascii-capable'
	| 'numbers-and-punctuation';

export type FormAutocapitalization = 'never' | 'words' | 'sentences' | 'characters';

export type FormTextFieldProps = {
	title: string;
	placeholder: string;
	text: string;
	onChangeText: (text: string) => void;
	keyboardType?: FormKeyboardType;
	textContentType?:
		| 'URL'
		| 'username'
		| 'password'
		| 'newPassword'
		| 'emailAddress'
		| 'oneTimeCode'
		| 'name';
	autocapitalization?: FormAutocapitalization;
	autocorrectionDisabled?: boolean;
	axis?: 'horizontal' | 'vertical';
	lineLimit?: { min: number; max: number };
	monospaced?: boolean;
	helper?: string;
	disabled?: boolean;
	layout?: FormFieldLayout;
};

export function resolvedLayout({
	layout = 'automatic',
	axis = 'horizontal',
	lineLimit,
	keyboardType
}: FormTextFieldProps): 'inline' | 'stacked' {
	if (layout !== 'automatic') return layout;
	return axis === 'vertical' || lineLimit !== undefined || keyboardType === 'url'
		? 'stacked'
		: 'inline';
}

export type FormSecureFieldProps = {
	title: string;
	placeholder: string;
	text: string;
	onChangeText: (text: string) => void;
	textContentType?: 'password' | 'newPassword' | 'oneTimeCode';
	helper?: string;
	disabled?: boolean;
};

export type FormNumberFieldProps = {
	title: string;
	placeholder: string;
	text: string;
	onChangeText: (text: string) => void;
	minValue?: number;
	maxValue?: number;
	helper?: string;
	disabled?: boolean;
};

function numberFieldValue(text: string, minValue: number) {
	const parsed = parseInt(text.trim(), 10);
	return Number.isNaN(parsed) ? minValue : parsed;
}

const clamp = (value: number, minValue: number, maxValue: number) =>
	Math.min(Math.max(value, minValue), maxValue);

export const adjustNumber = (text: string, delta: number, minValue: number, maxValue: number) =>
	String(clamp(numberFieldValue(text, minValue) + delta, minValue, maxValue));

export const boundedNumber = (text: string, minValue: number, maxValue: number) =>
	clamp(numberFieldValue(text, minValue), minValue, maxValue);

const widestStepperRange = 50;

export function stepperRange(minValue?: number, maxValue?: number) {
	if (minValue === undefined || maxValue === undefined) return undefined;
	return maxValue - minValue <= widestStepperRange ? { min: minValue, max: maxValue } : undefined;
}

export type FormValueRowProps = {
	title: string;
	value: string;
	helper?: string;
	monospaced?: boolean;
	layout?: 'inline' | 'stacked';
};

export type FormPickerOption<Value extends string | number> = { label: string; value: Value };

export type FormPickerProps<Value extends string | number> = {
	title: string;
	selection: Value;
	onSelectionChange: (value: Value) => void;
	options: FormPickerOption<Value>[];
	helper?: string;
};
