import { HStack, Label, Link, List, Section, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	font,
	foregroundStyle,
	frame,
	listStyle,
	padding,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';

import {
	LabelGroupInfo,
	LabelResourceKindTitle,
	labelValueIsMonospaced,
	labelValueText,
	parseWellKnownLabels,
	type LabelEntry,
	type LabelField,
	type LabelResource,
	type LabelValue
} from '@/core/well-known-labels';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';

import { CachedAsyncImageSwiftUI } from './cached-async-image-swiftui';
import { Image } from './swiftui-image';

const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
const leading = frame({ maxWidth: Infinity, alignment: 'leading' });

function ValueView({ value }: { value: LabelValue }) {
	const accent = useAccentColor();
	if (value.kind === 'boolean') {
		return (
			<Text
				modifiers={[
					font({ textStyle: 'body', weight: 'semibold' }),
					foregroundStyle(value.value ? systemColors.green : systemColors.gray)
				]}
			>
				{labelValueText(value)}
			</Text>
		);
	}
	if (value.kind === 'url') {
		return (
			<Link
				label={value.display}
				destination={value.href}
				modifiers={[font({ textStyle: 'body' }), foregroundStyle(accent)]}
			/>
		);
	}
	if (value.kind === 'icon' && value.previewUrl) {
		return (
			<HStack spacing={8}>
				<CachedAsyncImageSwiftUI
					url={value.previewUrl}
					size={22}
					fallback={<Image systemName="photo" modifiers={[secondary]} />}
				/>
				<Text modifiers={[font({ textStyle: 'body', design: 'monospaced' }), textSelection(true)]}>
					{value.rawValue}
				</Text>
			</HStack>
		);
	}
	if (value.kind === 'datetime') {
		return (
			<VStack alignment="leading" spacing={2}>
				<Text modifiers={[font({ textStyle: 'body' })]}>{labelValueText(value)}</Text>
				<Text
					modifiers={[
						font({ textStyle: 'caption', design: 'monospaced' }),
						secondary,
						textSelection(true)
					]}
				>
					{value.iso}
				</Text>
			</VStack>
		);
	}
	return (
		<Text
			modifiers={[
				font({
					textStyle: 'body',
					design: labelValueIsMonospaced(value) ? 'monospaced' : 'default'
				}),
				textSelection(true),
				leading
			]}
		>
			{labelValueText(value)}
		</Text>
	);
}

function FieldRow({ field }: { field: LabelField }) {
	return (
		<VStack alignment="leading" spacing={3} modifiers={[leading, padding({ vertical: 2 })]}>
			<Text modifiers={[font({ textStyle: 'caption' }), secondary]}>{field.label}</Text>
			<ValueView value={field.value} />
		</VStack>
	);
}

function RawRow({ entry }: { entry: LabelEntry }) {
	return (
		<VStack alignment="leading" spacing={3} modifiers={[leading, padding({ vertical: 2 })]}>
			<Text
				modifiers={[
					font({ textStyle: 'caption', design: 'monospaced' }),
					secondary,
					textSelection(true)
				]}
			>
				{entry.key}
			</Text>
			<Text
				modifiers={[
					font({ textStyle: 'body', design: 'monospaced' }),
					textSelection(true),
					leading
				]}
			>
				{entry.value}
			</Text>
		</VStack>
	);
}

function ResourceSection({
	resource,
	systemImage
}: {
	resource: LabelResource;
	systemImage: string;
}) {
	const accent = useAccentColor();
	const kind = LabelResourceKindTitle[resource.kind];
	const header = [resource.name, kind].filter(Boolean).join(' · ');
	return (
		<Section header={<Label title={header} systemImage={systemImage as SFSymbol} />}>
			{resource.meta.length > 0 ? (
				<HStack modifiers={[accessibilityElement('combine')]}>
					<Text modifiers={[font({ textStyle: 'caption', design: 'monospaced' }), secondary]}>
						{resource.meta.join(' · ')}
					</Text>
					<Spacer />
				</HStack>
			) : null}
			{resource.codeBlock ? (
				<VStack alignment="leading" spacing={6} modifiers={[leading, padding({ vertical: 2 })]}>
					<Text modifiers={[font({ textStyle: 'caption' }), secondary]}>
						{resource.codeBlock.kind === 'rule' ? 'Rule' : 'Command'}
					</Text>
					<Text
						modifiers={[
							font({ textStyle: 'body', design: 'monospaced' }),
							textSelection(true),
							leading
						]}
					>
						{resource.codeBlock.value}
					</Text>
					{resource.codeBlock.links.map((link) =>
						link.href ? (
							<Link
								key={link.label}
								label={link.label}
								destination={link.href}
								modifiers={[
									font({ textStyle: 'caption', design: 'monospaced' }),
									foregroundStyle(accent)
								]}
							/>
						) : (
							<Text
								key={link.label}
								modifiers={[font({ textStyle: 'caption', design: 'monospaced' }), secondary]}
							>
								{link.label}
							</Text>
						)
					)}
				</VStack>
			) : null}
			{resource.fields.map((field) => (
				<FieldRow key={`${field.rawKey}:${field.label}`} field={field} />
			))}
		</Section>
	);
}

export function WellKnownLabelsList({ labels }: { labels: Record<string, string> | undefined }) {
	const parsed = parseWellKnownLabels(labels);
	return (
		<List modifiers={[listStyle('insetGrouped')]}>
			{parsed.groups.map((group) => {
				const info = LabelGroupInfo[group.id];
				return [
					...(group.fields.length > 0
						? [
								<Section
									key={group.id}
									header={<Label title={info.title} systemImage={info.systemImage as SFSymbol} />}
								>
									{group.fields.map((field) => (
										<FieldRow key={`${field.rawKey}:${field.label}`} field={field} />
									))}
								</Section>
							]
						: []),
					...group.resources.map((resource) => (
						<ResourceSection
							key={`${group.id}:${resource.id}`}
							resource={resource}
							systemImage={info.systemImage}
						/>
					))
				];
			})}
			{parsed.other.length > 0 ? (
				<Section
					header={
						<Label title={parsed.groups.length > 0 ? 'Other Labels' : 'Labels'} systemImage="tag" />
					}
				>
					{parsed.other.map((entry) => (
						<RawRow key={entry.key} entry={entry} />
					))}
				</Section>
			) : null}
		</List>
	);
}
