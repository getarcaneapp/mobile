import {
	Button,
	DisclosureGroup,
	HStack,
	Label,
	LabeledContent,
	ProgressView,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	buttonStyle,
	font,
	foregroundStyle,
	labelStyle,
	monospacedDigit,
	progressViewStyle,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';

import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';

import type { BackupStorageStat } from './backup-storage';
import type { BackupStorageModel } from './use-backup-storage';

const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });

function StatRow({ stat }: { stat: BackupStorageStat }) {
	return (
		<LabeledContent
			label={
				<VStack alignment="leading" spacing={2}>
					<Text>{stat.label}</Text>
					{stat.detail !== '' ? (
						<Text modifiers={[font({ textStyle: 'caption' }), secondary]}>{stat.detail}</Text>
					) : null}
				</VStack>
			}
		>
			<Text modifiers={[monospacedDigit()]}>{stat.value}</Text>
		</LabeledContent>
	);
}

function RefreshButton({ model }: { model: BackupStorageModel }) {
	if (model.refreshing) return <ProgressView />;
	return (
		<Button
			label="Refresh storage figures"
			systemImage="arrow.clockwise"
			onPress={model.refresh}
			modifiers={[labelStyle('iconOnly'), buttonStyle('borderless')]}
		/>
	);
}

export function BackupStorageSection({ model }: { model: BackupStorageModel }) {
	const accent = useAccentColor();
	const [expanded, setExpanded] = useState(false);
	if (!model.visible) return null;
	const summary = model.summary;
	return (
		<Section title="Backup Storage">
			{summary === undefined ? (
				<HStack spacing={8}>
					<Label
						title="Storage figures are unavailable"
						systemImage="exclamationmark.triangle.fill"
						modifiers={[foregroundStyle(systemColors.orange)]}
					/>
					<Spacer />
					<RefreshButton model={model} />
				</HStack>
			) : (
				<VStack alignment="leading" spacing={8}>
					<HStack alignment="firstTextBaseline" spacing={6}>
						<VStack alignment="leading" spacing={2} modifiers={[accessibilityElement('combine')]}>
							<Text
								modifiers={[
									font({ textStyle: summary.isEmpty ? 'headline' : 'title2', weight: 'semibold' }),
									monospacedDigit(),
									...(summary.isEmpty ? [secondary] : [])
								]}
							>
								{summary.headline}
							</Text>
							<Text modifiers={[font({ textStyle: 'subheadline' }), secondary]}>
								{summary.caption}
							</Text>
						</VStack>
						<Spacer />
						<RefreshButton model={model} />
					</HStack>
					{!summary.isEmpty ? (
						<ProgressView
							value={summary.storedFraction}
							modifiers={[progressViewStyle('linear'), tint(accent)]}
						/>
					) : null}
					{summary.savedText !== undefined || summary.updatedText !== undefined ? (
						<HStack spacing={8}>
							{summary.savedText !== undefined ? (
								<Label
									title={summary.savedText}
									systemImage="arrow.down"
									modifiers={[
										font({ textStyle: 'caption', weight: 'semibold' }),
										foregroundStyle(systemColors.green)
									]}
								/>
							) : null}
							<Spacer />
							{summary.updatedText !== undefined ? (
								<Text modifiers={[font({ textStyle: 'caption' }), secondary]}>
									{summary.updatedText}
								</Text>
							) : null}
						</HStack>
					) : null}
				</VStack>
			)}
			{summary !== undefined && summary.stats.length > 0 ? (
				<DisclosureGroup isExpanded={expanded} onIsExpandedChange={setExpanded}>
					<DisclosureGroup.Label>
						<Text>Breakdown</Text>
					</DisclosureGroup.Label>
					{summary.stats.map((stat) => (
						<StatRow key={stat.id} stat={stat} />
					))}
				</DisclosureGroup>
			) : null}
			{summary?.failureText !== undefined ? (
				<Label
					title={summary.failureText}
					systemImage="exclamationmark.triangle.fill"
					modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(systemColors.orange)]}
				/>
			) : null}
		</Section>
	);
}
