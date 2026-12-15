import { Button, HStack, Label, Menu, Section, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityAddTraits,
	accessibilityHidden,
	contentShape,
	font,
	foregroundStyle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';

import {
	useEnvironmentFilter,
	useEnvironmentsStore,
	useFilterableEnvironments
} from '@/stores/environments-store';
import { useAccentColor } from '@/theme/accent';

import {
	environmentActionIsMenu,
	environmentTitle,
	type EnvironmentActionButtonProps,
	type EnvironmentLabelProps,
	type EnvironmentLoadFailuresSectionProps
} from './environment-label.types';

export function EnvironmentLabel({ name, color }: EnvironmentLabelProps) {
	if (!name) return null;
	return (
		<HStack
			spacing={4}
			modifiers={[
				font({ textStyle: 'caption' }),
				foregroundStyle(color ?? { type: 'hierarchical', style: 'secondary' })
			]}
		>
			<Image systemName="server.rack" modifiers={[accessibilityHidden(true)]} />
			<Text>{name}</Text>
		</HStack>
	);
}

export function EnvironmentFilterSection() {
	const accent = useAccentColor();
	const environments = useFilterableEnvironments();
	const filter = useEnvironmentFilter();
	if (environments.length === 0) return null;
	const row = (title: string, selected: boolean, onPress: () => void, key?: string) => (
		<Button
			key={key}
			onPress={onPress}
			modifiers={selected ? [accessibilityAddTraits(['isSelected'])] : []}
		>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'primary' })]}>
					{title}
				</Text>
				<Spacer minLength={0} />
				{selected ? <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} /> : null}
			</HStack>
		</Button>
	);
	return (
		<Section title="Agents">
			{row('All Agents', !environments.some((e) => filter.includes(e.id)), () =>
				useEnvironmentsStore.getState().setEnvironmentFilter([])
			)}
			{environments.map((environment) =>
				row(
					environmentTitle(environment),
					filter.includes(environment.id),
					() => useEnvironmentsStore.getState().toggleEnvironmentFilter(environment.id),
					environment.id
				)
			)}
		</Section>
	);
}

export function EnvironmentLoadFailuresSection({
	failures,
	retry
}: EnvironmentLoadFailuresSectionProps) {
	if (failures.length === 0) return null;
	return (
		<Section>
			{failures.map((failure) => (
				<VStack key={failure.id} alignment="leading" spacing={4}>
					<Label
						title={`Couldn't load ${environmentTitle(failure.environment)}`}
						systemImage="exclamationmark.triangle"
					/>
					<Text
						modifiers={[
							font({ textStyle: 'footnote' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' })
						]}
					>
						{failure.message}
					</Text>
				</VStack>
			))}
			<Button label="Retry" onPress={retry} />
		</Section>
	);
}

export function EnvironmentActionButton({
	title,
	systemImage,
	environments,
	action
}: EnvironmentActionButtonProps) {
	const first = environments[0];
	if (environmentActionIsMenu(environments)) {
		return (
			<Menu label={<Label title={title} systemImage={systemImage as SFSymbol} />}>
				{environments.map((environment) => (
					<Button
						key={environment.id}
						label={environmentTitle(environment)}
						onPress={() => action(environment.id)}
					/>
				))}
			</Menu>
		);
	}
	if (!first) return null;
	return (
		<Button label={title} systemImage={systemImage as SFSymbol} onPress={() => action(first.id)} />
	);
}
