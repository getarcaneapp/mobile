import {
	Button,
	Form,
	NavigationStack,
	Text,
	Toggle,
	Toolbar,
	ToolbarItem,
	VStack
} from '@expo/ui/swift-ui';
import { disabled, navigationTitle, tag } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';

import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';

import {
	booleanFieldState,
	scalarFieldState,
	settingBoolean,
	settingScalar,
	validName
} from '../compose-actions';
import { useComposeBinding, type ComposeBindingRef } from '../compose-session';
import { composeErrorMessage } from '../model/compose-errors';
import type { ComposeFieldOptions } from '../model/compose-field-options';
import {
	BoundField,
	ErrorText,
	MenuPicker,
	plainTextInput,
	Sheet,
	TrailingField,
	ValueRow
} from './compose-ui.ios';

export function ComposeValuePicker({
	title,
	options,
	value,
	onChange
}: {
	title: string;
	options: ComposeFieldOptions;
	value: string;
	onChange: (value: string) => void;
}) {
	const [custom, setCustom] = useState(false);
	const isOther = value !== '' && !options.values.includes(value);
	const selection = custom || isOther ? '__custom__' : value;
	return (
		<>
			<MenuPicker
				label={title}
				selection={selection}
				onSelectionChange={(next: string) => {
					const isCustom = next === '__custom__';
					setCustom(isCustom);
					if (!isCustom) onChange(next);
					else if (options.values.includes(value)) onChange('');
				}}
			>
				<Text modifiers={[tag('')]}>Choose…</Text>
				{options.values.map((option) => (
					<Text key={option} modifiers={[tag(option)]}>
						{options.label(option)}
					</Text>
				))}
				{options.allowsCustom ? (
					<Text modifiers={[tag('__custom__')]}>Custom value…</Text>
				) : isOther ? (
					<Text modifiers={[tag('__custom__')]}>{value}</Text>
				) : null}
			</MenuPicker>
			{options.allowsCustom && (custom || isOther) ? (
				<BoundField placeholder="Custom value or ${VARIABLE}" value={value} onChange={onChange} />
			) : null}
		</>
	);
}

export function ComposeScalarField({
	bindingRef,
	path,
	title,
	readOnly,
	integer = false
}: {
	bindingRef: ComposeBindingRef;
	path: string[];
	title: string;
	readOnly: boolean;
	integer?: boolean;
}) {
	const binding = useComposeBinding(bindingRef);
	const [error, setError] = useState<string>();
	const state = scalarFieldState(binding.text, path);
	if (!state.editable) return <ValueRow title={title} value="Unavailable" />;
	const set = (value: string) => {
		if (readOnly) return;
		try {
			binding.setText(settingScalar(binding.text, path, value, integer));
			setError(undefined);
		} catch (caught) {
			setError(composeErrorMessage(caught));
		}
	};
	return (
		<>
			{state.options.values.length === 0 ? (
				<TrailingField title={title} value={state.value} onChange={set} disabled={readOnly} />
			) : (
				<VStack modifiers={[disabled(readOnly)]}>
					<ComposeValuePicker
						title={title}
						options={state.options}
						value={state.value}
						onChange={set}
					/>
				</VStack>
			)}
			<ErrorText error={error} caption />
		</>
	);
}

export function ComposeBooleanField({
	bindingRef,
	path,
	title,
	readOnly,
	defaultValue = false
}: {
	bindingRef: ComposeBindingRef;
	path: string[];
	title: string;
	readOnly: boolean;
	defaultValue?: boolean;
}) {
	const binding = useComposeBinding(bindingRef);
	const [error, setError] = useState<string>();
	const state = booleanFieldState(binding.text, path, defaultValue);
	return (
		<>
			{state.editable ? (
				<Toggle
					label={title}
					isOn={state.isOn}
					onIsOnChange={(enabled) => {
						if (readOnly) return;
						try {
							binding.setText(settingBoolean(binding.text, path, enabled));
							setError(undefined);
						} catch (caught) {
							setError(composeErrorMessage(caught));
						}
					}}
					modifiers={[disabled(readOnly)]}
				/>
			) : (
				<ValueRow title={title} value="Unavailable" />
			)}
			<ErrorText error={error} />
		</>
	);
}

export function ComposeNameSheet({
	isPresented,
	onDismiss,
	title,
	placeholder,
	save
}: {
	isPresented: boolean;
	onDismiss: () => void;
	title: string;
	placeholder: string;
	save: (name: string) => string | undefined;
}) {
	return (
		<Sheet isPresented={isPresented} onDismiss={onDismiss}>
			<NameSheetContent title={title} placeholder={placeholder} save={save} dismiss={onDismiss} />
		</Sheet>
	);
}

function NameSheetContent({
	title,
	placeholder,
	save,
	dismiss
}: {
	title: string;
	placeholder: string;
	save: (name: string) => string | undefined;
	dismiss: () => void;
}) {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const [name, setName] = useState('');
	const [error, setError] = useState<string>();
	return (
		<NavigationStack>
			<Toolbar>
				<Form modifiers={[...sheetGlassModifiers(), navigationTitle(title), ...plainTextInput]}>
					<BoundField placeholder={placeholder} value={name} onChange={setName} />
					<ErrorText error={error} />
				</Form>
				<Toolbar.Content>
					<ToolbarItem placement="cancellationAction">
						<Button label="Cancel" onPress={dismiss} modifiers={toolbarSymbol} />
					</ToolbarItem>
					<ToolbarItem placement="confirmationAction">
						<Button
							label="Add"
							onPress={() => {
								const result = save(name);
								setError(result);
								if (result === undefined) dismiss();
							}}
							modifiers={[disabled(!validName(name)), ...toolbarSymbol]}
						/>
					</ToolbarItem>
				</Toolbar.Content>
			</Toolbar>
		</NavigationStack>
	);
}
