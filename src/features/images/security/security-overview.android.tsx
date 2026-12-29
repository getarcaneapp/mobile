import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { formatCount, formatPercent } from '@/core/number-formatting';
import { nextInstanceKey } from '@/core/with-cleanup';
import type { VulnerabilitySeveritySummary } from '@/sdk/models/vulnerability/Vulnerability';
import type {
	VulnerabilityRiskExposure,
	VulnerabilityRiskOverview,
	VulnerabilityRiskScoreDriver
} from '@/sdk/types/VulnerabilityRiskOverview';
import { colors, systemColors } from '@/theme/colors';
import { ColumnChart } from '@/ui/charts/column-chart';
import { LineChart } from '@/ui/charts/line-chart';
import { Meter } from '@/ui/charts/meter';
import { MetricRing } from '@/ui/charts/metric-ring';
import { SegmentLegend, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal } from '@/ui/charts/segmented-bar.types';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue, GlanceCard, GlanceCardHeader } from '@/ui/components/glance-card';
import type { GlanceCardHeaderProps } from '@/ui/components/glance-card.types';
import { m3 } from '@/ui/components/material-colors';
import { CardEntranceView } from '@/ui/components/motion-views';
import { ImageReferenceLine, RowIcon } from '@/ui/components/row-icon';
import { SkeletonRect, SkeletonShimmer } from '@/ui/components/skeleton';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Icon } from '@/ui/Icon';

import { ChangeLabel } from './change-label';
import { MaterialSegmentedButtons } from './material-segmented';
import { releaseRiskScoreMemory, RiskScoreRing } from './risk-score-ring';
import {
	collapsedFindingCount,
	deltaPresentation,
	driverRows,
	exposureSegments,
	FindingRanks,
	overviewPresentation,
	rankedFindings,
	rankedImages,
	riskDomain,
	severityColumns,
	severityFromColumn,
	shareOf,
	trendLine,
	type FindingRank,
	type RankedFinding,
	type RankedImage
} from './security-overview-logic';
import {
	scoreRingSize,
	severityChartHeight,
	tileRingSize,
	trendCardHeight,
	type SecurityOverviewProps
} from './security-overview.types';
import type { AllVulnerabilitiesModel } from './use-all-vulnerabilities';
import { SeverityBadge } from './vulnerability-rows';

const cardRadius = 28;
const tabular = { fontVariant: ['tabular-nums' as const] };
const mono = { fontFamily: monoFamily };

function PriorityCard({
	overview,
	onPress
}: {
	overview: VulnerabilityRiskOverview;
	onPress: () => void;
}) {
	const [memoryKey] = useState(() => nextInstanceKey('overview'));
	useEffect(() => () => releaseRiskScoreMemory(memoryKey), [memoryKey]);
	const p = overviewPresentation(overview);
	const points = trendLine(overview, 30);
	const delta = overview.delta7d === undefined ? undefined : deltaPresentation(overview.delta7d);
	return (
		<GlanceCard onPress={onPress} label={p.accessibility}>
			<GlanceCardHeader
				title="Patch Priority"
				systemImage="gauge.with.dots.needle.33percent"
				tint={systemColors.blue}
			/>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
				<RiskScoreRing
					target={p.scoreTarget}
					unavailable={p.scoreUnavailable}
					color={p.scoreColor}
					memoryKey={memoryKey}
					size={scoreRingSize}
					lineWidth={12}
				/>
				<View style={{ flex: 1, gap: 4 }}>
					<Text
						numberOfLines={1}
						adjustsFontSizeToFit
						style={{ fontSize: 32, lineHeight: 40, color: colors.label }}
					>
						{p.bandLabel}
					</Text>
					{delta ? (
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
							<Icon name={delta.systemImage} size={18} color={delta.color} />
							<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, flexShrink: 1 }]}>
								{delta.title}
							</Text>
						</View>
					) : null}
				</View>
			</View>
			{points.length > 1 ? (
				<LineChart
					lines={[{ id: 'risk', tint: p.scoreColor ?? systemColors.gray, points }]}
					height={trendCardHeight}
					domain={riskDomain}
				/>
			) : null}
		</GlanceCard>
	);
}

function ExploitedSymbol() {
	return (
		<View accessible accessibilityLabel="Known exploited">
			<Icon name="flame.fill" size={16} color={systemColors.red} />
		</View>
	);
}

function FixFirstCard({
	driver,
	onPress
}: {
	driver: VulnerabilityRiskScoreDriver;
	onPress: () => void;
}) {
	return (
		<GlanceCard onPress={onPress}>
			<GlanceCardHeader
				title="Fix First"
				systemImage="wrench.and.screwdriver"
				tint={systemColors.teal}
			/>
			<View style={{ gap: 6 }}>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
					<Text style={[m3Type.titleLarge, { color: colors.label }]}>{driver.vulnerabilityId}</Text>
					{driver.knownExploited ? <ExploitedSymbol /> : null}
				</View>
				<Text
					numberOfLines={1}
					style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}
				>{`${driver.pkgName} → ${driver.fixedVersion}`}</Text>
				<ImageReferenceLine reference={driver.imageName} />
			</View>
		</GlanceCard>
	);
}

function FindingsCard({
	summary,
	model
}: {
	summary: VulnerabilitySeveritySummary;
	model: AllVulnerabilitiesModel;
}) {
	const columns = severityColumns(summary);
	return (
		<GlanceCard>
			<Pressable onPress={model.showAllFindings} accessibilityRole="button" style={{ gap: 14 }}>
				<GlanceCardHeader
					title="Findings"
					systemImage="chart.bar.fill"
					tint={systemColors.orange}
				/>
				<BigValue value={{ amount: formatCount(segmentTotal(columns)) }} caption="total" />
			</Pressable>
			<ColumnChart
				columns={columns}
				height={severityChartHeight}
				onSelect={(id) => model.showSeverity(severityFromColumn(id))}
			/>
		</GlanceCard>
	);
}

function RingTile({
	title,
	systemImage,
	tint,
	count,
	total,
	unit,
	onPress
}: GlanceCardHeaderProps & {
	count: number;
	total: number;
	unit?: string;
	onPress?: () => void;
}) {
	const fraction = shareOf(count, total);
	const caption = `${formatCount(count)} of ${formatCount(total)}`;
	return (
		<GlanceCard
			onPress={onPress}
			label={[title, caption, unit].filter((part) => part !== undefined).join(' ')}
		>
			<GlanceCardHeader title={title} systemImage={systemImage} tint={tint} />
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<View style={{ flex: 1 }}>
					<BigValue value={{ amount: formatPercent(fraction) }} size="tile" />
					<Text
						numberOfLines={1}
						adjustsFontSizeToFit
						style={[m3Type.bodySmall, tabular, { color: colors.secondaryLabel }]}
					>
						{caption}
					</Text>
				</View>
				<MetricRing progress={fraction} tint={tint} size={tileRingSize} lineWidth={7} />
			</View>
		</GlanceCard>
	);
}

function ScannedTile({ scanned, total }: { scanned: number; total: number }) {
	return (
		<RingTile
			title="Scanned"
			unit="images"
			systemImage="doc.text.magnifyingglass"
			tint={systemColors.blue}
			count={scanned}
			total={total}
		/>
	);
}

function ExposureCard({ exposure }: { exposure: VulnerabilityRiskExposure }) {
	const segments = exposureSegments(exposure);
	return (
		<GlanceCard>
			<GlanceCardHeader
				title="Exposure"
				systemImage="shippingbox.fill"
				tint={systemColors.indigo}
			/>
			<BigValue value={{ amount: formatCount(exposure.running) }} caption="in running images" />
			<SegmentedBar segments={segments} />
			<SegmentLegend segments={segments} />
		</GlanceCard>
	);
}

function DriversCard({ overview }: { overview: VulnerabilityRiskOverview }) {
	const { driversFooter } = overviewPresentation(overview);
	return (
		<GlanceCard>
			<GlanceCardHeader
				title="Risk Drivers"
				systemImage="exclamationmark.shield.fill"
				tint={systemColors.red}
			/>
			{driverRows(overview).map((row) => (
				<View
					key={row.id}
					accessible
					style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44 }}
				>
					<RowIcon systemImage={row.systemImage} tint={systemColors[row.tint]} size={36} />
					<Text style={[m3Type.bodyLarge, { flex: 1, color: colors.label }]}>{row.label}</Text>
					{row.change ? <ChangeLabel change={row.change} /> : null}
					<Text
						accessibilityLabel={row.value ?? 'Unavailable'}
						style={[
							m3Type.titleMedium,
							tabular,
							{ color: row.value === undefined ? colors.secondaryLabel : colors.label }
						]}
					>
						{row.value ?? '–'}
					</Text>
				</View>
			))}
			{driversFooter ? (
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{driversFooter}</Text>
			) : null}
		</GlanceCard>
	);
}

const rankedRowStyle = {
	marginHorizontal: -20,
	paddingHorizontal: 20,
	paddingVertical: 8,
	gap: 10
} as const;

function FindingRow({ finding, onPress }: { finding: RankedFinding; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			android_ripple={{ color: colors.separator as string }}
			style={rankedRowStyle}
		>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
				<SeverityBadge severity={finding.severity} />
				<View style={{ flex: 1, gap: 2 }}>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
						<Text style={[m3Type.titleSmall, { color: colors.label }]}>{finding.id}</Text>
						{finding.knownExploited ? <ExploitedSymbol /> : null}
					</View>
					<Text
						numberOfLines={1}
						style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}
					>
						{finding.package}
					</Text>
				</View>
				<View style={{ alignItems: 'flex-end' }}>
					<Text style={[m3Type.titleMedium, tabular, { color: colors.label }]}>
						{finding.value}
					</Text>
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
						{finding.caption}
					</Text>
				</View>
			</View>
			<Meter fraction={finding.fraction} tint={finding.tint} height={5} />
		</Pressable>
	);
}

function TopVulnerabilitiesCard({
	overview,
	model
}: {
	overview: VulnerabilityRiskOverview;
	model: AllVulnerabilitiesModel;
}) {
	const [rank, setRank] = useState<FindingRank>('risk');
	const [showsAll, setShowsAll] = useState(false);
	const findings = rankedFindings(overview, rank);
	if (findings.length === 0) return null;
	const visible = showsAll ? findings : findings.slice(0, collapsedFindingCount);
	return (
		<GlanceCard>
			<GlanceCardHeader
				title="Top Vulnerabilities"
				systemImage="list.number"
				tint={systemColors.pink}
			/>
			<MaterialSegmentedButtons options={FindingRanks} selection={rank} onSelect={setRank} />
			<View>
				{visible.map((finding) => (
					<FindingRow
						key={finding.id}
						finding={finding}
						onPress={() => model.showVulnerability(finding.id)}
					/>
				))}
			</View>
			{findings.length > collapsedFindingCount ? (
				<Pressable
					onPress={() => setShowsAll(!showsAll)}
					accessibilityRole="button"
					android_ripple={{ color: colors.separator as string }}
					style={{
						alignSelf: 'center',
						paddingHorizontal: 24,
						paddingVertical: 10,
						borderRadius: 20,
						overflow: 'hidden'
					}}
				>
					<Text style={[m3Type.labelLarge, { color: m3.primary }]}>
						{showsAll ? 'Show less' : 'Show all'}
					</Text>
				</Pressable>
			) : null}
		</GlanceCard>
	);
}

function ImageRow({ image, onPress }: { image: RankedImage; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			android_ripple={{ color: colors.separator as string }}
			style={rankedRowStyle}
		>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
				<View style={{ flex: 1, gap: 2 }}>
					<Text
						numberOfLines={1}
						ellipsizeMode="head"
						style={[m3Type.titleSmall, { color: colors.label }]}
					>
						{image.name}
					</Text>
					<Text numberOfLines={1} style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
						{image.caption}
					</Text>
				</View>
				<Text
					accessibilityLabel={image.value ?? 'Unavailable'}
					style={[
						m3Type.titleMedium,
						tabular,
						{ color: image.value === undefined ? colors.secondaryLabel : colors.label }
					]}
				>
					{image.value ?? '–'}
				</Text>
			</View>
			<Meter fraction={image.fraction} tint={image.tint} height={5} />
		</Pressable>
	);
}

function RiskiestImagesCard({
	overview,
	model
}: {
	overview: VulnerabilityRiskOverview;
	model: AllVulnerabilitiesModel;
}) {
	const images = rankedImages(overview);
	if (images.length === 0) return null;
	return (
		<GlanceCard>
			<GlanceCardHeader
				title="Riskiest Images"
				systemImage="square.stack.3d.up.fill"
				tint={systemColors.purple}
			/>
			<View>
				{images.map((image) => (
					<ImageRow
						key={image.id}
						image={image}
						onPress={() => model.openImageVulnerabilities(image.id, image.name)}
					/>
				))}
			</View>
		</GlanceCard>
	);
}

function OverviewCards({
	overview,
	model
}: {
	overview: VulnerabilityRiskOverview;
	model: AllVulnerabilitiesModel;
}) {
	const { drivers, scoreDriver } = overview;
	if (drivers.imagesScanned === 0) {
		return (
			<UnavailableView
				title="No scans yet"
				systemImage="shield.lefthalf.filled"
				description="Scan an image to see the security overview."
				fills={false}
			/>
		);
	}
	return (
		<>
			<CardEntranceView id="security-priority">
				<PriorityCard overview={overview} onPress={model.openPatchPriority} />
			</CardEntranceView>
			{scoreDriver ? (
				<CardEntranceView id="security-fix-first" index={1}>
					<FixFirstCard
						driver={scoreDriver}
						onPress={() => model.showVulnerability(scoreDriver.vulnerabilityId)}
					/>
				</CardEntranceView>
			) : null}
			<CardEntranceView id="security-findings" index={2}>
				<FindingsCard summary={overview.summary} model={model} />
			</CardEntranceView>
			<CardEntranceView id="security-tiles" index={3} style={{ flexDirection: 'row', gap: 12 }}>
				{drivers.findings > 0 ? (
					<RingTile
						title="Fixable"
						systemImage="checkmark.shield.fill"
						tint={systemColors.green}
						count={drivers.fixable}
						total={drivers.findings}
						onPress={model.showFixable}
					/>
				) : null}
				<ScannedTile scanned={drivers.imagesScanned} total={drivers.imagesTotal} />
			</CardEntranceView>
			{drivers.findings > 0 ? <ExposureCard exposure={overview.exposure} /> : null}
			<DriversCard overview={overview} />
			<TopVulnerabilitiesCard overview={overview} model={model} />
			<RiskiestImagesCard overview={overview} model={model} />
		</>
	);
}

function SummaryCards({ model }: { model: AllVulnerabilitiesModel }) {
	const { summary, overviewError } = model;
	return (
		<>
			{overviewError ? (
				<ErrorBanner message={overviewError} severity="warning" retry={model.retryOverview} />
			) : null}
			{summary?.summary ? <FindingsCard summary={summary.summary} model={model} /> : null}
			{summary ? (
				<ScannedTile scanned={summary.scannedImages} total={summary.totalImages} />
			) : overviewError ? null : (
				<UnavailableView
					title="Security overview unavailable"
					systemImage="shield.lefthalf.filled"
					fills={false}
				/>
			)}
		</>
	);
}

function OverviewSkeleton() {
	return (
		<SkeletonShimmer>
			<View importantForAccessibility="no-hide-descendants" style={{ gap: 12 }}>
				<SkeletonRect height={320} cornerRadius={cardRadius} />
				<SkeletonRect height={140} cornerRadius={cardRadius} />
				<SkeletonRect height={280} cornerRadius={cardRadius} />
				<View style={{ flexDirection: 'row', gap: 12 }}>
					<View style={{ flex: 1 }}>
						<SkeletonRect height={130} cornerRadius={cardRadius} />
					</View>
					<View style={{ flex: 1 }}>
						<SkeletonRect height={130} cornerRadius={cardRadius} />
					</View>
				</View>
			</View>
		</SkeletonShimmer>
	);
}

export function SecurityOverview({ model, refreshControl }: SecurityOverviewProps) {
	const { overview } = model;
	return (
		<ScrollView
			key={model.overviewEnvironmentID}
			style={{ flex: 1 }}
			contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32, gap: 12 }}
			refreshControl={refreshControl}
		>
			{overview ? (
				<OverviewCards overview={overview} model={model} />
			) : model.isOverviewLoading ? (
				<OverviewSkeleton />
			) : (
				<SummaryCards model={model} />
			)}
		</ScrollView>
	);
}
