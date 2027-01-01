import { Button, Circle, Divider, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityAddTraits,
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	background,
	buttonStyle,
	contentShape,
	contentTransition,
	fixedSize,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	padding,
	shapes
} from '@expo/ui/swift-ui/modifiers';

import { systemColors, withOpacity } from '@/theme/colors';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { MeterSwiftUI } from '@/ui/charts/meter-swiftui';
import { SegmentLegend, SegmentedBar } from '@/ui/charts/segmented-bar';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { EnvironmentLabel } from '@/ui/components/environment-label';
import { BigValue, GlanceCard, GlanceCardHeader } from '@/ui/components/glance-card';
import { cardRowLinkStyle } from '@/ui/components/swiftui-motion';

import type { GlanceRow, GlanceWidget } from '../dashboard-glance';
import type { DashboardWidgetAppearance } from '../dashboard-widgets';
import {
	glanceChartHeight,
	type GlancePanelProps,
	type StatTileProps,
	type WidgetCardProps,
	type WidgetRowsProps
} from './widget-card.types';

export const secondaryStyle = { type: 'hierarchical', style: 'secondary' } as const;

const headerProps = ({ title, systemImage, tint }: DashboardWidgetAppearance) => ({
	title,
	systemImage,
	tint: systemColors[tint]
});

export function WidgetCard({ appearance, accessory, onOpen, children }: WidgetCardProps) {
	return (
		<GlanceCard>
			{onOpen ? (
				<Button
					onPress={onOpen}
					modifiers={[buttonStyle('plain'), accessibilityLabel(appearance.title)]}
				>
					<GlanceCardHeader {...headerProps(appearance)} accessory={accessory} showsChevron />
				</Button>
			) : (
				<GlanceCardHeader {...headerProps(appearance)} accessory={accessory} />
			)}
			{children}
		</GlanceCard>
	);
}

export function WidgetMessage({ text }: { text: string }) {
	return (
		<Text
			modifiers={[
				font({ textStyle: 'subheadline' }),
				foregroundStyle(secondaryStyle),
				frame({ maxWidth: Infinity, alignment: 'leading' })
			]}
		>
			{text}
		</Text>
	);
}

export function WidgetLoading({ label }: { label?: string }) {
	return (
		<VStack modifiers={[frame({ maxWidth: Infinity }), padding({ vertical: 12 })]}>
			<ArcaneLoadingViewSwiftUI label={label} variant="inline" />
		</VStack>
	);
}

function MeterRow({ row }: { row: GlanceRow }) {
	return (
		<VStack
			alignment="leading"
			spacing={6}
			modifiers={[accessibilityElement('ignore'), accessibilityLabel(`${row.label}: ${row.text}`)]}
		>
			<HStack modifiers={[font({ textStyle: 'footnote' }), lineLimit(1)]}>
				<Text modifiers={[foregroundStyle(secondaryStyle)]}>{row.label}</Text>
				<Spacer minLength={8} />
				<Text
					modifiers={[
						font({ textStyle: 'footnote', weight: 'semibold' }),
						monospacedDigit(),
						contentTransition('numericText')
					]}
				>
					{row.text}
				</Text>
			</HStack>
			<MeterSwiftUI fraction={row.fraction} tint={row.tint} height={6} />
		</VStack>
	);
}

export function GlanceContent({ widget }: { widget: GlanceWidget }) {
	const { value, caption, chart, bar, rows, isLoading, message } = widget;
	if (message !== undefined) return <WidgetMessage text={message} />;
	if (isLoading || !value) return <WidgetLoading />;
	const legend = widget.legend ?? bar;
	return (
		<>
			<BigValue value={value} caption={caption} />
			{chart ? <LineChartSwiftUI {...chart} height={glanceChartHeight(chart.showsTime)} /> : null}
			{bar ? <SegmentedBar segments={bar} /> : null}
			{legend ? <SegmentLegend segments={legend} /> : null}
			{rows && rows.length > 0 ? (
				<VStack alignment="leading" spacing={10}>
					{rows.map((row) => (
						<MeterRow key={row.id} row={row} />
					))}
				</VStack>
			) : null}
		</>
	);
}

export function GlancePanel({ appearance, widget, accessory, onPress }: GlancePanelProps) {
	return (
		<GlanceCard onPress={onPress}>
			<GlanceCardHeader
				{...headerProps(appearance)}
				accessory={accessory}
				showsChevron={onPress !== undefined}
			/>
			<GlanceContent widget={widget} />
		</GlanceCard>
	);
}

export function StatTile({ appearance, value, detail, loading = false, onPress }: StatTileProps) {
	const shown = loading ? '—' : (value ?? '—');
	return (
		<GlanceCard onPress={onPress} label={`${appearance.title}: ${shown}, ${detail}`}>
			<GlanceCardHeader {...headerProps(appearance)} showsChevron={onPress !== undefined} />
			<VStack alignment="leading" spacing={2}>
				<BigValue value={{ amount: shown }} size="tile" />
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle(secondaryStyle),
						lineLimit(1)
					]}
				>
					{detail}
				</Text>
			</VStack>
		</GlanceCard>
	);
}

export function WidgetRows<T>({ items, keyFor, labelFor, onPress, children }: WidgetRowsProps<T>) {
	return (
		<VStack spacing={0} modifiers={[padding({ vertical: -6 })]}>
			{items.map((item, index) => {
				const row = (
					<HStack
						spacing={12}
						modifiers={[padding({ vertical: 10 }), contentShape(shapes.rectangle())]}
					>
						{children(item)}
					</HStack>
				);
				return (
					<VStack key={keyFor(item)} spacing={0}>
						{index > 0 ? <Divider /> : null}
						{onPress ? (
							<Button
								onPress={() => onPress(item)}
								modifiers={[
									cardRowLinkStyle(),
									...(labelFor
										? [
												accessibilityElement('ignore'),
												accessibilityLabel(labelFor(item)),
												accessibilityAddTraits(['isButton'])
											]
										: [])
								]}
							>
								{row}
							</Button>
						) : (
							row
						)}
					</VStack>
				);
			})}
		</VStack>
	);
}

export function Dot({ color }: { color: Parameters<typeof foregroundStyle>[0] }) {
	return (
		<Circle
			modifiers={[
				foregroundStyle(color),
				frame({ width: 8, height: 8 }),
				accessibilityHidden(true)
			]}
		/>
	);
}

export function TrailingCaption({ text }: { text: string }) {
	return (
		<Text
			modifiers={[
				font({ textStyle: 'footnote' }),
				monospacedDigit(),
				foregroundStyle(secondaryStyle),
				contentTransition('numericText'),
				lineLimit(1),
				fixedSize()
			]}
		>
			{text}
		</Text>
	);
}

export function CountBadge({ count }: { count: number | undefined }) {
	if (!count || count < 2) return null;
	return (
		<Text
			modifiers={[
				font({ textStyle: 'caption2', weight: 'semibold' }),
				monospacedDigit(),
				foregroundStyle(secondaryStyle),
				padding({ horizontal: 6, vertical: 2 }),
				background(withOpacity('#8E8E93', 0.16), shapes.capsule()),
				fixedSize()
			]}
		>
			{`×${count}`}
		</Text>
	);
}

export function RowText({
	title,
	detail,
	badge,
	agent
}: {
	title: string;
	detail?: string;
	badge?: number;
	agent?: { name: string | undefined; color: string };
}) {
	return (
		<VStack alignment="leading" spacing={3}>
			<HStack spacing={6}>
				<Text
					modifiers={[
						font({ textStyle: 'subheadline', weight: 'medium' }),
						foregroundStyle({ type: 'hierarchical', style: 'primary' }),
						lineLimit(1),
						minimumScaleFactor(0.85)
					]}
				>
					{title}
				</Text>
				<CountBadge count={badge} />
			</HStack>
			{agent ? <EnvironmentLabel name={agent.name} color={agent.color} /> : null}
			{detail ? (
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle(secondaryStyle),
						lineLimit(1)
					]}
				>
					{detail}
				</Text>
			) : null}
		</VStack>
	);
}
