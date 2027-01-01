import { Stack } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { formatBytes, measureBytes } from '@/core/byte-formatting';
import { formatCount } from '@/core/number-formatting';
import { SectionTitle } from '@/features/networks/android-parts';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';
import { colors, systemColors } from '@/theme/colors';
import { SegmentDot, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal, type BarSegment } from '@/ui/charts/segmented-bar.types';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue } from '@/ui/components/glance-card';
import {
	GroupedFlashList,
	groupPosition,
	type GroupedListEntry
} from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Icon } from '@/ui/Icon';
import { useRefreshControl } from '@/ui/material/use-refresh-control';

import { M3Section, ValueRow } from '../shared/android-material';
import type { AndroidToolbarItem } from '../shared/android-toolbar';
import {
	connectionKindStyle,
	connectionLines,
	connectionSegments,
	diagnosticsSections,
	filterLogRows,
	formatAge,
	heapSegments,
	logLevelFilters,
	logTimeLabel,
	logTone,
	logToneStyle,
	type DiagnosticLogRow
} from './diagnostics-model';
import { DiagnosticsToolbar, LiveChart } from './android-parts';
import {
	useDiagnosticsSection,
	useDiagnosticsValue,
	useMemoryPoints,
	type DiagnosticsSectionModel
} from './use-diagnostics';

type SectionProps = { model: DiagnosticsSectionModel };

const listContentStyle = { paddingBottom: 32 };
const rowStyle = { paddingHorizontal: 16, paddingVertical: 12 };
const mono = { fontFamily: monoFamily };

function Loading() {
	return (
		<View style={{ paddingVertical: 48, alignItems: 'center' }}>
			<ActivityIndicator color={m3.primary as string} />
		</View>
	);
}

function ErrorHeader({ message, retry }: { message: string | undefined; retry: () => void }) {
	if (!message) return null;
	return (
		<View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
			<ErrorBanner message={message} severity="warning" retry={retry} />
		</View>
	);
}

function SegmentRow({ segment }: { segment: BarSegment }) {
	return (
		<View
			accessible
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: segment.systemImage ? 56 : 48,
				paddingHorizontal: 16
			}}
		>
			{segment.systemImage ? (
				<RowIcon systemImage={segment.systemImage} tint={systemColors[segment.tint]} />
			) : (
				<SegmentDot segment={segment} />
			)}
			<Text style={[m3Type.bodyLarge, { flex: 1, color: colors.label }]}>{segment.label}</Text>
			<Text
				style={[m3Type.bodyMedium, { color: colors.secondaryLabel, fontVariant: ['tabular-nums'] }]}
			>
				{segment.text}
			</Text>
		</View>
	);
}

function SnapshotPage({ model, children }: SectionProps & { children: ReactNode }) {
	const error = useDiagnosticsValue(model.store, (s) => s.snapshotError);
	const hasSnapshot = useDiagnosticsValue(model.store, (s) => s.snapshot !== undefined);
	const refreshControl = useRefreshControl(model.refresh);
	return (
		<ScrollView
			style={{ backgroundColor: colors.systemGroupedBackground }}
			contentContainerStyle={listContentStyle}
			refreshControl={refreshControl}
		>
			<ErrorHeader message={error} retry={() => void model.refresh()} />
			{hasSnapshot ? children : error ? null : <Loading />}
		</ScrollView>
	);
}

function MemorySection({ model }: SectionProps) {
	const memory = useDiagnosticsValue(model.store, (s) => s.snapshot?.memory);
	const points = useMemoryPoints(model.store);
	const segments = memory ? heapSegments(memory) : [];
	return (
		<SnapshotPage model={model}>
			{memory ? (
				<>
					<M3Section>
						<View style={{ padding: 20, gap: 16 }}>
							<BigValue value={measureBytes(memory.heapInuse)} caption="in use" size="page" />
							<LiveChart
								points={points}
								tint={systemColors.indigo}
								height={190}
								formatTick={formatBytes}
							/>
						</View>
						<ValueRow title="System Total" value={formatBytes(memory.sys)} />
					</M3Section>
					{segments.length > 0 ? (
						<M3Section title="Heap">
							<View style={{ padding: 16 }}>
								<SegmentedBar segments={segments} height={16} />
							</View>
							{segments.map((segment) => (
								<SegmentRow key={segment.id} segment={segment} />
							))}
						</M3Section>
					) : null}
				</>
			) : null}
		</SnapshotPage>
	);
}

type EntryKind =
	| { kind: 'title'; title: string }
	| { kind: 'connection'; connection: WebSocketConnectionInfo; age: string }
	| { kind: 'log'; row: DiagnosticLogRow };

type Row = { key: string } & EntryKind;
type Entry = GroupedListEntry & EntryKind;

function grouped(rows: Row[]): Entry[] {
	return rows.map((row, index) => ({
		...row,
		type: row.kind,
		grouped: groupPosition(index, rows.length)
	}));
}

function titleEntry(key: string, title: string): Entry {
	return { key, type: 'title', kind: 'title', title };
}

function ConnectionRow({ connection, age }: { connection: WebSocketConnectionInfo; age: string }) {
	const style = connectionKindStyle(connection.kind);
	return (
		<View
			accessible
			style={{ ...rowStyle, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 72 }}
		>
			<RowIcon systemImage={style.systemImage} tint={systemColors[style.tint]} size={40} />
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{style.label}</Text>
				{connectionLines(connection).map((line) => (
					<Text
						key={line}
						numberOfLines={1}
						ellipsizeMode="middle"
						style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}
					>
						{line}
					</Text>
				))}
			</View>
			<Text style={[m3Type.labelMedium, { color: colors.secondaryLabel }]}>{age}</Text>
		</View>
	);
}

function LogRow({ row }: { row: DiagnosticLogRow }) {
	const { tint, systemImage } = logToneStyle[logTone(row.entry.level)];
	return (
		<View style={{ ...rowStyle, flexDirection: 'row', gap: 16 }}>
			<Icon name={systemImage} size={20} color={systemColors[tint]} />
			<View style={{ flex: 1, gap: 4 }}>
				<Text selectable style={[m3Type.bodyMedium, { color: colors.label }]}>
					{row.entry.message}
				</Text>
				{row.attrs ? (
					<Text selectable style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}>
						{row.attrs}
					</Text>
				) : null}
				<Text style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>
					{`${row.entry.level.toUpperCase()} · ${logTimeLabel(row.entry.time)}`}
				</Text>
			</View>
		</View>
	);
}

function renderEntry(entry: Entry): ReactNode {
	switch (entry.kind) {
		case 'title':
			return <SectionTitle title={entry.title} />;
		case 'connection':
			return <ConnectionRow connection={entry.connection} age={entry.age} />;
		case 'log':
			return <LogRow row={entry.row} />;
	}
}

function SectionList({
	model,
	entries,
	error,
	header,
	footer
}: SectionProps & {
	entries: Entry[];
	error: string | undefined;
	header?: ReactElement | null;
	footer?: ReactElement | null;
}) {
	const refreshControl = useRefreshControl(model.refresh);
	return (
		<GroupedFlashList
			data={entries}
			renderEntry={renderEntry}
			header={
				<>
					<ErrorHeader message={error} retry={() => void model.refresh()} />
					{header}
				</>
			}
			footer={footer}
			contentContainerStyle={listContentStyle}
			refreshControl={refreshControl}
		/>
	);
}

function ConnectionsHeader({ model }: SectionProps) {
	const counts = useDiagnosticsValue(model.store, (s) => s.snapshot?.websocket.snapshot);
	if (!counts) return null;
	const segments = connectionSegments(counts);
	return (
		<M3Section>
			<View style={{ padding: 20, gap: 16 }}>
				<BigValue
					value={{ amount: formatCount(segmentTotal(segments)), unit: '' }}
					caption="active"
					size="page"
				/>
				<SegmentedBar segments={segments} height={16} />
			</View>
			{segments.map((segment) => (
				<SegmentRow key={segment.id} segment={segment} />
			))}
		</M3Section>
	);
}

function ConnectionsSection({ model }: SectionProps) {
	const connections = useDiagnosticsValue(model.store, (s) => s.snapshot?.websocket.connections);
	const timestamp = useDiagnosticsValue(model.store, (s) => s.snapshot?.timestamp ?? '');
	const error = useDiagnosticsValue(model.store, (s) => s.snapshotError);
	const entries =
		connections && connections.length > 0
			? [
					titleEntry('open', 'Open Now'),
					...grouped(
						connections.map((connection) => ({
							key: connection.id,
							kind: 'connection',
							connection,
							age: formatAge(connection.startedAt, timestamp)
						}))
					)
				]
			: [];
	return (
		<SectionList
			model={model}
			entries={entries}
			error={error}
			header={<ConnectionsHeader model={model} />}
			footer={!connections && !error ? <Loading /> : null}
		/>
	);
}

function LogsSection({ model }: SectionProps) {
	const logs = useDiagnosticsValue(model.store, (s) => s.logs);
	const error = useDiagnosticsValue(model.store, (s) => s.logsError);
	const rows = [...filterLogRows(logs, model.logLevel, model.searchText)].reverse();
	const entries = grouped(rows.map((row) => ({ key: String(row.id), kind: 'log', row })));
	return (
		<SectionList
			model={model}
			entries={entries}
			error={error}
			header={<View style={{ height: 12 }} />}
			footer={
				rows.length > 0 ? null : (
					<UnavailableView
						title={logs.length > 0 ? 'No Matches' : 'Waiting for Logs'}
						systemImage={logs.length > 0 ? 'magnifyingglass' : diagnosticsSections.logs.systemImage}
						fills={false}
					/>
				)
			}
		/>
	);
}

function SectionContent({ model }: SectionProps) {
	switch (model.section) {
		case 'memory':
			return <MemorySection model={model} />;
		case 'connections':
			return <ConnectionsSection model={model} />;
		case 'logs':
			return <LogsSection model={model} />;
	}
}

export function DiagnosticsSectionScreen() {
	const model = useDiagnosticsSection();
	const { section, setSearchText } = model;
	const items: AndroidToolbarItem[] =
		section === 'logs'
			? [
					{
						kind: 'menu',
						id: 'log-options',
						icon: 'line.3.horizontal.decrease.circle',
						label: 'Log options',
						items: [
							...logLevelFilters.map((filter) => ({
								id: `level-${filter.value}`,
								title: filter.title,
								checked: model.logLevel === filter.value,
								onPress: () => model.setLogLevel(filter.value)
							})),
							{ id: 'clear', title: 'Clear', destructive: true, onPress: model.clearLogs }
						]
					}
				]
			: [];
	return (
		<>
			<Stack.Screen
				options={{
					title: diagnosticsSections[section].title,
					headerSearchBarOptions:
						section === 'logs'
							? {
									placeholder: 'Search logs',
									onChangeText: (event) => setSearchText(event.nativeEvent.text),
									onClose: () => setSearchText('')
								}
							: undefined
				}}
			/>
			<DiagnosticsToolbar store={model.store} showsPause={model.showsPause} items={items} />
			<SectionContent model={model} />
		</>
	);
}
