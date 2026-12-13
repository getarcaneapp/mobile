import { Text, View } from 'react-native';

import { M3Section, ValueRow } from '@/features/containers/android-material';
import { MaterialSegmentedButtons } from '@/features/images/security/material-segmented';
import { shortDayLabel } from '@/core/date-formatting';
import type { UpdatedResource } from '@/sdk/models/updater/Updater';
import { colors, systemColors } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';

import {
	OverviewRanges,
	overviewBars,
	overviewChartAccessibility,
	overviewHasActivity,
	overviewPeak,
	overviewStats,
	updatedResourceKey,
	updatedResourceSubtitle
} from './updater-overview-logic';
import type { UpdaterOverviewModel } from './use-updater-overview';

const chartHeight = 96;

function ResourceRow({ resource }: { resource: UpdatedResource }) {
	const subtitle = updatedResourceSubtitle(resource);
	return (
		<View
			accessible
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 56,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{resource.name}
				</Text>
				{subtitle !== '' ? (
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={1}>
						{subtitle}
					</Text>
				) : null}
			</View>
			<Text style={[m3Type.titleSmall, { color: colors.label, fontVariant: ['tabular-nums'] }]}>
				{String(resource.updates)}
			</Text>
		</View>
	);
}

export function UpdaterOverviewSections({ model }: { model: UpdaterOverviewModel }) {
	const { overview, days } = model;
	if (!overview) return null;
	const hasActivity = overviewHasActivity(overview);
	const bars = overviewBars(overview, days);
	const peak = overviewPeak(bars);
	const first = bars[0];
	const last = bars[bars.length - 1];
	return (
		<View style={{ paddingBottom: 8 }}>
			<M3Section title="Updates per Day">
				<View style={{ padding: 16, gap: 12 }}>
					<MaterialSegmentedButtons
						options={OverviewRanges}
						selection={days}
						onSelect={model.setDays}
					/>
					{hasActivity ? (
						<View style={{ gap: 4 }}>
							<View
								accessible
								accessibilityLabel={overviewChartAccessibility(overview, days)}
								style={{
									height: chartHeight,
									flexDirection: 'row',
									alignItems: 'flex-end',
									gap: 1
								}}
							>
								{bars.map((bar) => (
									<View key={bar.date} style={{ flex: 1, justifyContent: 'flex-end' }}>
										<View
											style={{
												height: (bar.failed / peak) * chartHeight,
												backgroundColor: systemColors.red
											}}
										/>
										<View
											style={{
												height: (bar.updated / peak) * chartHeight,
												backgroundColor: m3.primary
											}}
										/>
									</View>
								))}
							</View>
							<View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
								<Text style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>
									{first ? shortDayLabel(first.date) : ''}
								</Text>
								<Text style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>
									{last ? shortDayLabel(last.date) : ''}
								</Text>
							</View>
						</View>
					) : (
						<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
							{`No updates applied in the last ${days} days.`}
						</Text>
					)}
				</View>
			</M3Section>
			{hasActivity ? (
				<>
					<M3Section title="Summary">
						{overviewStats(overview).map((stat) => (
							<ValueRow
								key={stat.id}
								title={stat.label}
								value={String(stat.value)}
								selectable={false}
							/>
						))}
					</M3Section>
					{overview.topContainers.length > 0 ? (
						<M3Section title="Most Updated Containers">
							{overview.topContainers.map((resource) => (
								<ResourceRow key={updatedResourceKey(resource)} resource={resource} />
							))}
						</M3Section>
					) : null}
					{overview.projectsUnavailable ? (
						<M3Section title="Most Updated Projects">
							<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, padding: 16 }]}>
								Project updates are unavailable because the containers could not be listed.
							</Text>
						</M3Section>
					) : overview.topProjects.length > 0 ? (
						<M3Section title="Most Updated Projects">
							{overview.topProjects.map((resource) => (
								<ResourceRow key={updatedResourceKey(resource)} resource={resource} />
							))}
						</M3Section>
					) : null}
				</>
			) : null}
		</View>
	);
}
