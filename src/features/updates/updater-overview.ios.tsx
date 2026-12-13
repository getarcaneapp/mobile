import {
	HStack,
	LabeledContent,
	Picker,
	Rectangle,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	monospacedDigit,
	padding,
	pickerStyle,
	tag
} from '@expo/ui/swift-ui/modifiers';

import { shortDayLabel } from '@/core/date-formatting';
import type { UpdatedResource } from '@/sdk/models/updater/Updater';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';

import {
	OverviewRanges,
	overviewBars,
	overviewChartAccessibility,
	overviewHasActivity,
	overviewPeak,
	overviewStats,
	updatedResourceKey,
	updatedResourceSubtitle,
	type OverviewRange
} from './updater-overview-logic';
import type { UpdaterOverviewModel } from './use-updater-overview';

const chartHeight = 96;
const barFrame = (share: number) => {
	const height = share * chartHeight;
	return frame({ maxWidth: Infinity, minHeight: height, maxHeight: height });
};
const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });

function ResourceRow({ resource }: { resource: UpdatedResource }) {
	const subtitle = updatedResourceSubtitle(resource);
	return (
		<HStack spacing={12} modifiers={[accessibilityElement('combine')]}>
			<VStack alignment="leading" spacing={2}>
				<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), lineLimit(1)]}>
					{resource.name}
				</Text>
				{subtitle !== '' ? (
					<Text modifiers={[font({ textStyle: 'caption' }), secondary, lineLimit(1)]}>
						{subtitle}
					</Text>
				) : null}
			</VStack>
			<Spacer minLength={8} />
			<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), monospacedDigit()]}>
				{String(resource.updates)}
			</Text>
		</HStack>
	);
}

export function UpdaterOverviewSections({ model }: { model: UpdaterOverviewModel }) {
	const accent = useAccentColor();
	const { overview, days } = model;
	if (!overview) return null;
	const hasActivity = overviewHasActivity(overview);
	const bars = overviewBars(overview, days);
	const peak = overviewPeak(bars);
	const first = bars[0];
	const last = bars[bars.length - 1];
	return (
		<>
			<Section title="Updates per Day">
				<VStack alignment="leading" spacing={10} modifiers={[padding({ vertical: 4 })]}>
					<Picker
						label="Range"
						selection={days}
						onSelectionChange={(value: OverviewRange) => model.setDays(value)}
						modifiers={[pickerStyle('segmented')]}
					>
						{OverviewRanges.map((range) => (
							<Text key={range.value} modifiers={[tag(range.value)]}>
								{range.title}
							</Text>
						))}
					</Picker>
					{hasActivity ? (
						<VStack spacing={4}>
							<HStack
								alignment="bottom"
								spacing={1}
								modifiers={[
									frame({ maxWidth: Infinity, minHeight: chartHeight, maxHeight: chartHeight }),
									accessibilityElement('ignore'),
									accessibilityLabel(overviewChartAccessibility(overview, days))
								]}
							>
								{bars.map((bar) => (
									<VStack key={bar.date} spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
										<Spacer minLength={0} />
										<Rectangle
											modifiers={[foregroundStyle(systemColors.red), barFrame(bar.failed / peak)]}
										/>
										<Rectangle
											modifiers={[foregroundStyle(accent), barFrame(bar.updated / peak)]}
										/>
									</VStack>
								))}
							</HStack>
							<HStack>
								<Text modifiers={[font({ textStyle: 'caption2' }), secondary, monospacedDigit()]}>
									{first ? shortDayLabel(first.date) : ''}
								</Text>
								<Spacer />
								<Text modifiers={[font({ textStyle: 'caption2' }), secondary, monospacedDigit()]}>
									{last ? shortDayLabel(last.date) : ''}
								</Text>
							</HStack>
						</VStack>
					) : (
						<Text modifiers={[font({ textStyle: 'subheadline' }), secondary]}>
							{`No updates applied in the last ${days} days.`}
						</Text>
					)}
				</VStack>
			</Section>
			{hasActivity ? (
				<>
					<Section title="Summary">
						{overviewStats(overview).map((stat) => (
							<LabeledContent key={stat.id} label={stat.label}>
								<Text modifiers={[monospacedDigit()]}>{String(stat.value)}</Text>
							</LabeledContent>
						))}
					</Section>
					{overview.topContainers.length > 0 ? (
						<Section title="Most Updated Containers">
							{overview.topContainers.map((resource) => (
								<ResourceRow key={updatedResourceKey(resource)} resource={resource} />
							))}
						</Section>
					) : null}
					{overview.projectsUnavailable ? (
						<Section title="Most Updated Projects">
							<Text modifiers={[font({ textStyle: 'subheadline' }), secondary]}>
								Project updates are unavailable because the containers could not be listed.
							</Text>
						</Section>
					) : overview.topProjects.length > 0 ? (
						<Section title="Most Updated Projects">
							{overview.topProjects.map((resource) => (
								<ResourceRow key={updatedResourceKey(resource)} resource={resource} />
							))}
						</Section>
					) : null}
				</>
			) : null}
		</>
	);
}
