import { Pressable, Text, View, type ColorValue } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { LineChart } from '@/ui/charts/line-chart';
import { Meter } from '@/ui/charts/meter';
import { SegmentLegend, SegmentedBar } from '@/ui/charts/segmented-bar';
import { Icon } from '@/ui/Icon';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { EnvironmentLabel } from '@/ui/components/environment-label';
import { BigValue, GlanceCard, GlanceCardHeader } from '@/ui/components/glance-card';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';

import type { GlanceRow, GlanceWidget } from '../dashboard-glance';
import type { DashboardWidgetAppearance } from '../dashboard-widgets';
import {
	glanceChartHeight,
	type GlancePanelProps,
	type StatTileProps,
	type WidgetCardProps,
	type WidgetRowsProps
} from './widget-card.types';

const cardPadding = 20;

const headerProps = ({ title, systemImage, tint }: DashboardWidgetAppearance) => ({
	title,
	systemImage,
	tint: systemColors[tint]
});

export function WidgetCard({ appearance, accessory, onOpen, children }: WidgetCardProps) {
	return (
		<GlanceCard>
			{onOpen ? (
				<Pressable
					onPress={onOpen}
					accessibilityRole="button"
					accessibilityLabel={appearance.title}
					android_ripple={{ color: colors.separator as string }}
					style={{
						marginHorizontal: -cardPadding,
						marginVertical: -10,
						paddingHorizontal: cardPadding,
						paddingVertical: 10
					}}
				>
					<GlanceCardHeader
						{...headerProps(appearance)}
						accessory={
							<>
								{accessory}
								<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />
							</>
						}
					/>
				</Pressable>
			) : (
				<GlanceCardHeader {...headerProps(appearance)} accessory={accessory} />
			)}
			{children}
		</GlanceCard>
	);
}

export function WidgetMessage({ text }: { text: string }) {
	return <Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>{text}</Text>;
}

export function WidgetLoading({ label }: { label?: string }) {
	return (
		<View style={{ alignItems: 'center', paddingVertical: 12 }}>
			<ArcaneLoadingView label={label} variant="inline" />
		</View>
	);
}

function MeterRow({ row }: { row: GlanceRow }) {
	return (
		<View accessible accessibilityLabel={`${row.label}: ${row.text}`} style={{ gap: 6 }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<Text
					numberOfLines={1}
					style={[m3Type.bodySmall, { flex: 1, color: colors.secondaryLabel }]}
				>
					{row.label}
				</Text>
				<Text style={[m3Type.labelMedium, { color: colors.label, fontVariant: ['tabular-nums'] }]}>
					{row.text}
				</Text>
			</View>
			<Meter fraction={row.fraction} tint={row.tint} height={6} />
		</View>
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
			{chart ? <LineChart {...chart} height={glanceChartHeight(chart.showsTime)} /> : null}
			{bar ? <SegmentedBar segments={bar} /> : null}
			{legend ? <SegmentLegend segments={legend} /> : null}
			{rows && rows.length > 0 ? (
				<View style={{ gap: 12 }}>
					{rows.map((row) => (
						<MeterRow key={row.id} row={row} />
					))}
				</View>
			) : null}
		</>
	);
}

export function GlancePanel({ appearance, widget, accessory, onPress }: GlancePanelProps) {
	return (
		<GlanceCard onPress={onPress}>
			<GlanceCardHeader {...headerProps(appearance)} accessory={accessory} />
			<GlanceContent widget={widget} />
		</GlanceCard>
	);
}

export function StatTile({ appearance, value, detail, loading = false, onPress }: StatTileProps) {
	const shown = loading ? '—' : (value ?? '—');
	return (
		<GlanceCard onPress={onPress} label={`${appearance.title}: ${shown}, ${detail}`}>
			<GlanceCardHeader {...headerProps(appearance)} />
			<View style={{ gap: 2 }}>
				<BigValue value={{ amount: shown }} size="tile" />
				<Text numberOfLines={1} style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
					{detail}
				</Text>
			</View>
		</GlanceCard>
	);
}

export function WidgetRows<T>({ items, keyFor, labelFor, onPress, children }: WidgetRowsProps<T>) {
	return (
		<View style={{ marginHorizontal: -cardPadding, marginVertical: -6 }}>
			{items.map((item, index) => (
				<View key={keyFor(item)}>
					{index > 0 ? (
						<View
							style={{
								height: 1,
								marginHorizontal: cardPadding,
								backgroundColor: colors.separator
							}}
						/>
					) : null}
					<Pressable
						onPress={onPress ? () => onPress(item) : undefined}
						disabled={!onPress}
						android_ripple={onPress ? { color: colors.separator as string } : undefined}
						accessibilityRole={onPress ? 'button' : undefined}
						accessibilityLabel={labelFor?.(item)}
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 12,
							paddingHorizontal: cardPadding,
							paddingVertical: 10
						}}
					>
						{children(item)}
					</Pressable>
				</View>
			))}
		</View>
	);
}

export function Dot({ color }: { color: ColorValue }) {
	return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

export function TrailingCaption({ text }: { text: string }) {
	return (
		<Text
			numberOfLines={1}
			style={[m3Type.bodySmall, { color: colors.secondaryLabel, fontVariant: ['tabular-nums'] }]}
		>
			{text}
		</Text>
	);
}

function CountBadge({ count }: { count: number | undefined }) {
	if (!count || count < 2) return null;
	return (
		<View
			style={{
				paddingHorizontal: 6,
				paddingVertical: 2,
				borderRadius: 8,
				backgroundColor: m3.surfaceContainerHighest
			}}
		>
			<Text style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>{`×${count}`}</Text>
		</View>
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
		<View style={{ flex: 1, gap: 3 }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
				<Text numberOfLines={1} style={[m3Type.titleSmall, { flexShrink: 1, color: colors.label }]}>
					{title}
				</Text>
				<CountBadge count={badge} />
			</View>
			{agent ? <EnvironmentLabel name={agent.name} color={agent.color} /> : null}
			{detail ? (
				<Text numberOfLines={1} style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
					{detail}
				</Text>
			) : null}
		</View>
	);
}
