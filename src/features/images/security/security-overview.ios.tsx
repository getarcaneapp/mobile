import {
	Button,
	Divider,
	HStack,
	Picker,
	RNHostView,
	ScrollView,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	background,
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	padding,
	pickerStyle,
	refreshable,
	shapes,
	tag,
	truncationMode
} from '@expo/ui/swift-ui/modifiers';
import { Fragment, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { formatCount, formatPercent } from '@/core/number-formatting';
import { nextInstanceKey } from '@/core/with-cleanup';
import type { VulnerabilitySeveritySummary } from '@/sdk/models/vulnerability/Vulnerability';
import type {
	VulnerabilityRiskExposure,
	VulnerabilityRiskOverview,
	VulnerabilityRiskScoreDriver
} from '@/sdk/types/VulnerabilityRiskOverview';
import { useAccentColor } from '@/theme/accent';
import { colors, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { ColumnChart } from '@/ui/charts/column-chart';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { MeterSwiftUI } from '@/ui/charts/meter-swiftui';
import { MetricRing } from '@/ui/charts/metric-ring';
import { SegmentLegend, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal } from '@/ui/charts/segmented-bar.types';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue, GlanceCard, GlanceCardHeader } from '@/ui/components/glance-card';
import { ImageReferenceLine, RowIcon } from '@/ui/components/row-icon';
import { SkeletonRect, SkeletonShimmer } from '@/ui/components/skeleton';
import { CardEntrance } from '@/ui/components/swiftui-motion';
import { Image } from '@/ui/components/swiftui-image';
import { UnavailableView } from '@/ui/components/unavailable-view';

import { ChangeLabel } from './change-label';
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

const secondaryStyle = { type: 'hierarchical', style: 'secondary' } as const;
const monoCaption = font({ textStyle: 'caption', design: 'monospaced' });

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
				showsChevron
			/>
			<HStack spacing={20}>
				<VStack modifiers={[frame({ width: scoreRingSize, height: scoreRingSize })]}>
					<RNHostView matchContents>
						<View style={{ width: scoreRingSize, height: scoreRingSize }}>
							<RiskScoreRing
								target={p.scoreTarget}
								unavailable={p.scoreUnavailable}
								color={p.scoreColor}
								memoryKey={memoryKey}
								size={scoreRingSize}
								lineWidth={12}
							/>
						</View>
					</RNHostView>
				</VStack>
				<VStack alignment="leading" spacing={6}>
					<Text
						modifiers={[
							font({ textStyle: 'title', design: 'rounded', weight: 'semibold' }),
							lineLimit(1),
							minimumScaleFactor(0.6)
						]}
					>
						{p.bandLabel}
					</Text>
					{delta ? (
						<HStack spacing={4}>
							<Image
								systemName={delta.systemImage as SFSymbol}
								modifiers={[
									font({ textStyle: 'subheadline', weight: 'semibold' }),
									foregroundStyle(delta.color)
								]}
							/>
							<Text
								modifiers={[
									font({ textStyle: 'subheadline' }),
									foregroundStyle(secondaryStyle),
									lineLimit(1),
									minimumScaleFactor(0.7)
								]}
							>
								{delta.title}
							</Text>
						</HStack>
					) : null}
				</VStack>
				<Spacer minLength={0} />
			</HStack>
			{points.length > 1 ? (
				<LineChartSwiftUI
					lines={[{ id: 'risk', tint: p.scoreColor ?? systemColors.gray, points }]}
					height={trendCardHeight}
					domain={riskDomain}
				/>
			) : null}
		</GlanceCard>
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
				showsChevron
			/>
			<VStack alignment="leading" spacing={6}>
				<HStack spacing={6}>
					<Text modifiers={[font({ textStyle: 'title3', design: 'rounded', weight: 'semibold' })]}>
						{driver.vulnerabilityId}
					</Text>
					{driver.knownExploited ? <ExploitedSymbol /> : null}
				</HStack>
				<Text modifiers={[monoCaption, foregroundStyle(secondaryStyle), lineLimit(1)]}>
					{`${driver.pkgName} → ${driver.fixedVersion}`}
				</Text>
				<ImageReferenceLine reference={driver.imageName} />
			</VStack>
		</GlanceCard>
	);
}

function ExploitedSymbol() {
	return (
		<Image
			systemName="flame.fill"
			modifiers={[
				font({ textStyle: 'caption', weight: 'semibold' }),
				foregroundStyle(systemColors.red),
				accessibilityLabel('Known exploited')
			]}
		/>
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
			<Button onPress={model.showAllFindings} modifiers={[buttonStyle('plain')]}>
				<VStack
					alignment="leading"
					spacing={12}
					modifiers={[frame({ maxWidth: Infinity }), contentShape(shapes.rectangle())]}
				>
					<GlanceCardHeader
						title="Findings"
						systemImage="chart.bar.fill"
						tint={systemColors.orange}
						showsChevron
					/>
					<BigValue value={{ amount: formatCount(segmentTotal(columns)) }} caption="total" />
				</VStack>
			</Button>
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
}: {
	title: string;
	systemImage: SFSymbol;
	tint: string;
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
			<GlanceCardHeader
				title={title}
				systemImage={systemImage}
				tint={tint}
				showsChevron={onPress !== undefined}
			/>
			<HStack spacing={8}>
				<VStack alignment="leading" spacing={2}>
					<BigValue value={{ amount: formatPercent(fraction) }} size="tile" />
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							monospacedDigit(),
							foregroundStyle(secondaryStyle),
							lineLimit(1),
							minimumScaleFactor(0.7)
						]}
					>
						{caption}
					</Text>
				</VStack>
				<Spacer minLength={0} />
				<VStack
					modifiers={[
						frame({ width: tileRingSize, height: tileRingSize }),
						accessibilityHidden(true)
					]}
				>
					<RNHostView matchContents>
						<View style={{ width: tileRingSize, height: tileRingSize }}>
							<MetricRing progress={fraction} tint={tint} size={tileRingSize} lineWidth={7} />
						</View>
					</RNHostView>
				</VStack>
			</HStack>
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
			{driverRows(overview).map((row, index) => (
				<Fragment key={row.id}>
					{index > 0 ? <Divider /> : null}
					<HStack spacing={12} modifiers={[accessibilityElement('combine')]}>
						<RowIcon systemImage={row.systemImage} tint={systemColors[row.tint]} size={30} />
						<Text modifiers={[lineLimit(1), minimumScaleFactor(0.8)]}>{row.label}</Text>
						<Spacer minLength={8} />
						{row.change ? <ChangeLabel change={row.change} /> : null}
						<Text
							modifiers={[
								font({ textStyle: 'headline', design: 'rounded' }),
								monospacedDigit(),
								...(row.value === undefined
									? [foregroundStyle(secondaryStyle), accessibilityLabel('Unavailable')]
									: [])
							]}
						>
							{row.value ?? '–'}
						</Text>
					</HStack>
				</Fragment>
			))}
			{driversFooter ? (
				<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondaryStyle)]}>
					{driversFooter}
				</Text>
			) : null}
		</GlanceCard>
	);
}

function FindingRow({ finding }: { finding: RankedFinding }) {
	return (
		<VStack spacing={8} modifiers={[contentShape(shapes.rectangle())]}>
			<HStack spacing={10}>
				<SeverityBadge severity={finding.severity} />
				<VStack alignment="leading" spacing={2}>
					<HStack spacing={5}>
						<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' })]}>
							{finding.id}
						</Text>
						{finding.knownExploited ? <ExploitedSymbol /> : null}
					</HStack>
					<Text modifiers={[monoCaption, foregroundStyle(secondaryStyle), lineLimit(1)]}>
						{finding.package}
					</Text>
				</VStack>
				<Spacer minLength={8} />
				<VStack alignment="trailing" spacing={2}>
					<Text modifiers={[font({ textStyle: 'headline', design: 'rounded' }), monospacedDigit()]}>
						{finding.value}
					</Text>
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							foregroundStyle(secondaryStyle),
							lineLimit(1)
						]}
					>
						{finding.caption}
					</Text>
				</VStack>
			</HStack>
			<MeterSwiftUI fraction={finding.fraction} tint={finding.tint} height={5} />
		</VStack>
	);
}

function TopVulnerabilitiesCard({
	overview,
	model
}: {
	overview: VulnerabilityRiskOverview;
	model: AllVulnerabilitiesModel;
}) {
	const accent = useAccentColor();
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
			<Picker
				label="Rank by"
				selection={rank}
				onSelectionChange={(value: FindingRank) => setRank(value)}
				modifiers={[pickerStyle('segmented')]}
			>
				{FindingRanks.map((option) => (
					<Text key={option.value} modifiers={[tag(option.value)]}>
						{option.title}
					</Text>
				))}
			</Picker>
			{visible.map((finding) => (
				<Button
					key={finding.id}
					onPress={() => model.showVulnerability(finding.id)}
					modifiers={[buttonStyle('plain'), padding({ vertical: 2 })]}
				>
					<FindingRow finding={finding} />
				</Button>
			))}
			{findings.length > collapsedFindingCount ? (
				<Button onPress={() => setShowsAll(!showsAll)} modifiers={[buttonStyle('plain')]}>
					<Text
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							foregroundStyle(accent),
							frame({ maxWidth: Infinity, minHeight: 28 }),
							contentShape(shapes.rectangle())
						]}
					>
						{showsAll ? 'Show Less' : 'Show All'}
					</Text>
				</Button>
			) : null}
		</GlanceCard>
	);
}

function ImageRow({ image }: { image: RankedImage }) {
	return (
		<VStack spacing={8} modifiers={[contentShape(shapes.rectangle())]}>
			<HStack spacing={10}>
				<VStack alignment="leading" spacing={2}>
					<Text
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							lineLimit(1),
							truncationMode('head')
						]}
					>
						{image.name}
					</Text>
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							foregroundStyle(secondaryStyle),
							lineLimit(1)
						]}
					>
						{image.caption}
					</Text>
				</VStack>
				<Spacer minLength={8} />
				<Text
					modifiers={[
						font({ textStyle: 'headline', design: 'rounded' }),
						monospacedDigit(),
						...(image.value === undefined
							? [foregroundStyle(secondaryStyle), accessibilityLabel('Unavailable')]
							: [])
					]}
				>
					{image.value ?? '–'}
				</Text>
			</HStack>
			<MeterSwiftUI fraction={image.fraction} tint={image.tint} height={5} />
		</VStack>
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
			{images.map((image) => (
				<Button
					key={image.id}
					onPress={() => model.openImageVulnerabilities(image.id, image.name)}
					modifiers={[buttonStyle('plain'), padding({ vertical: 2 })]}
				>
					<ImageRow image={image} />
				</Button>
			))}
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
			<CardEntrance id="security-priority">
				<PriorityCard overview={overview} onPress={model.openPatchPriority} />
			</CardEntrance>
			{scoreDriver ? (
				<CardEntrance id="security-fix-first" index={1}>
					<FixFirstCard
						driver={scoreDriver}
						onPress={() => model.showVulnerability(scoreDriver.vulnerabilityId)}
					/>
				</CardEntrance>
			) : null}
			<CardEntrance id="security-findings" index={2}>
				<FindingsCard summary={overview.summary} model={model} />
			</CardEntrance>
			<CardEntrance id="security-tiles" index={3}>
				<HStack spacing={16}>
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
				</HStack>
			</CardEntrance>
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
			<VStack spacing={16} modifiers={[accessibilityHidden(true)]}>
				<SkeletonRect height={300} cornerRadius={Radius.card} />
				<SkeletonRect height={130} cornerRadius={Radius.card} />
				<SkeletonRect height={260} cornerRadius={Radius.card} />
				<HStack spacing={16}>
					<SkeletonRect height={116} cornerRadius={Radius.card} />
					<SkeletonRect height={116} cornerRadius={Radius.card} />
				</HStack>
			</VStack>
		</SkeletonShimmer>
	);
}

export function SecurityOverview({ model }: SecurityOverviewProps) {
	const { overview } = model;
	return (
		<ScrollView
			modifiers={[refreshable(model.refresh), background(colors.systemGroupedBackground)]}
		>
			<VStack
				key={model.overviewEnvironmentID}
				spacing={16}
				modifiers={[padding({ horizontal: 16, bottom: 16, top: 4 })]}
			>
				{overview ? (
					<OverviewCards overview={overview} model={model} />
				) : model.isOverviewLoading ? (
					<OverviewSkeleton />
				) : (
					<SummaryCards model={model} />
				)}
			</VStack>
		</ScrollView>
	);
}
