import {
	HStack,
	LabeledContent,
	List,
	ProgressView,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	font,
	foregroundStyle,
	lineLimit,
	listStyle,
	monospacedDigit,
	padding,
	refreshable,
	textSelection,
	truncationMode
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';

import { formatBytes, measureBytes } from '@/core/byte-formatting';
import { formatCount } from '@/core/number-formatting';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { SegmentDot, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal, type BarSegment } from '@/ui/charts/segmented-bar.types';
import { BigValue } from '@/ui/components/glance-card';
import { RowIcon } from '@/ui/components/row-icon';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Host } from '@/ui/host';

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
import {
	LiveChartView,
	PauseToolbar,
	secondaryStyle,
	StatusSymbol,
	tertiaryStyle
} from './diagnostics-parts';
import {
	useDiagnosticsSection,
	useDiagnosticsValue,
	useMemoryPoints,
	type DiagnosticsSectionModel
} from './use-diagnostics';

type SectionProps = { model: DiagnosticsSectionModel };

const caption = font({ textStyle: 'caption' });
const monoCaption = font({ textStyle: 'caption', design: 'monospaced' });
const monoSmall = font({ textStyle: 'caption2', design: 'monospaced' });

function SectionList({ model, children }: SectionProps & { children: ReactNode }) {
	return (
		<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>{children}</List>
	);
}

function ErrorSection({ message }: { message: string | undefined }) {
	if (!message) return null;
	return (
		<Section>
			<HStack spacing={10}>
				<StatusSymbol systemImage="exclamationmark.triangle.fill" tint={systemColors.orange} />
				<Text>{message}</Text>
			</HStack>
		</Section>
	);
}

function LoadingSection() {
	return (
		<Section>
			<HStack modifiers={[padding({ vertical: 24 })]}>
				<Spacer />
				<ProgressView />
				<Spacer />
			</HStack>
		</Section>
	);
}

function EmptySection({ title, systemImage }: { title: string; systemImage: string }) {
	return (
		<Section>
			<UnavailableView title={title} systemImage={systemImage} fills={false} />
		</Section>
	);
}

function SegmentRow({ segment }: { segment: BarSegment }) {
	return (
		<HStack spacing={12} modifiers={[accessibilityElement('combine')]}>
			{segment.systemImage ? (
				<RowIcon systemImage={segment.systemImage} tint={systemColors[segment.tint]} size={30} />
			) : (
				<SegmentDot segment={segment} />
			)}
			<Text>{segment.label}</Text>
			<Spacer minLength={8} />
			<Text modifiers={[monospacedDigit(), foregroundStyle(secondaryStyle)]}>{segment.text}</Text>
		</HStack>
	);
}

function MemorySection({ model }: SectionProps) {
	const memory = useDiagnosticsValue(model.store, (s) => s.snapshot?.memory);
	const error = useDiagnosticsValue(model.store, (s) => s.snapshotError);
	const points = useMemoryPoints(model.store);
	const segments = memory ? heapSegments(memory) : [];
	return (
		<SectionList model={model}>
			<ErrorSection message={error} />
			{memory ? (
				<>
					<Section>
						<VStack alignment="leading" spacing={14} modifiers={[padding({ vertical: 8 })]}>
							<BigValue value={measureBytes(memory.heapInuse)} size="page" caption="in use" />
							<LiveChartView
								points={points}
								tint={systemColors.indigo}
								height={190}
								formatTick={formatBytes}
							/>
						</VStack>
						<LabeledContent label="System Total">
							<Text modifiers={[monospacedDigit()]}>{formatBytes(memory.sys)}</Text>
						</LabeledContent>
					</Section>
					{segments.length > 0 ? (
						<Section title="Heap">
							<VStack modifiers={[padding({ vertical: 6 })]}>
								<SegmentedBar segments={segments} height={16} />
							</VStack>
							{segments.map((segment) => (
								<SegmentRow key={segment.id} segment={segment} />
							))}
						</Section>
					) : null}
				</>
			) : error ? null : (
				<LoadingSection />
			)}
		</SectionList>
	);
}

function ConnectionRow({ connection, age }: { connection: WebSocketConnectionInfo; age: string }) {
	const style = connectionKindStyle(connection.kind);
	return (
		<HStack spacing={12} modifiers={[accessibilityElement('combine')]}>
			<RowIcon systemImage={style.systemImage} tint={systemColors[style.tint]} size={34} />
			<VStack alignment="leading" spacing={2}>
				<Text>{style.label}</Text>
				{connectionLines(connection).map((line) => (
					<Text
						key={line}
						modifiers={[
							monoCaption,
							foregroundStyle(secondaryStyle),
							lineLimit(1),
							truncationMode('middle')
						]}
					>
						{line}
					</Text>
				))}
			</VStack>
			<Spacer minLength={8} />
			<Text
				modifiers={[
					font({ textStyle: 'subheadline' }),
					monospacedDigit(),
					foregroundStyle(secondaryStyle)
				]}
			>
				{age}
			</Text>
		</HStack>
	);
}

function ConnectionsSection({ model }: SectionProps) {
	const websocket = useDiagnosticsValue(model.store, (s) => s.snapshot?.websocket);
	const timestamp = useDiagnosticsValue(model.store, (s) => s.snapshot?.timestamp ?? '');
	const error = useDiagnosticsValue(model.store, (s) => s.snapshotError);
	const segments = websocket ? connectionSegments(websocket.snapshot) : [];
	return (
		<SectionList model={model}>
			<ErrorSection message={error} />
			{websocket ? (
				<>
					<Section>
						<VStack alignment="leading" spacing={14} modifiers={[padding({ vertical: 8 })]}>
							<BigValue
								value={{ amount: formatCount(segmentTotal(segments)), unit: '' }}
								size="page"
								caption="active"
							/>
							<SegmentedBar segments={segments} height={16} />
						</VStack>
						{segments.map((segment) => (
							<SegmentRow key={segment.id} segment={segment} />
						))}
					</Section>
					{websocket.connections.length > 0 ? (
						<Section title="Open Now">
							<List.ForEach
								data={websocket.connections}
								keyExtractor={(connection) => connection.id}
								estimatedItemSize={56}
							>
								{({ item }) => (
									<ConnectionRow connection={item} age={formatAge(item.startedAt, timestamp)} />
								)}
							</List.ForEach>
						</Section>
					) : null}
				</>
			) : error ? null : (
				<LoadingSection />
			)}
		</SectionList>
	);
}

function LogRow({ row }: { row: DiagnosticLogRow }) {
	const { tint, systemImage } = logToneStyle[logTone(row.entry.level)];
	return (
		<HStack alignment="top" spacing={8}>
			<StatusSymbol systemImage={systemImage} tint={systemColors[tint]} />
			<VStack alignment="leading" spacing={4}>
				<Text modifiers={[font({ textStyle: 'subheadline' }), textSelection(true)]}>
					{row.entry.message}
				</Text>
				{row.attrs ? (
					<Text modifiers={[monoSmall, foregroundStyle(secondaryStyle), textSelection(true)]}>
						{row.attrs}
					</Text>
				) : null}
				<Text modifiers={[caption, monospacedDigit(), foregroundStyle(tertiaryStyle)]}>
					{`${row.entry.level.toUpperCase()} · ${logTimeLabel(row.entry.time)}`}
				</Text>
			</VStack>
		</HStack>
	);
}

function LogsSection({ model }: SectionProps) {
	const logs = useDiagnosticsValue(model.store, (s) => s.logs);
	const error = useDiagnosticsValue(model.store, (s) => s.logsError);
	const rows = [...filterLogRows(logs, model.logLevel, model.searchText)].reverse();
	const isFiltering = model.logLevel !== 'all' || model.searchText.trim() !== '';
	return (
		<SectionList model={model}>
			<ErrorSection message={error} />
			{rows.length === 0 ? (
				<EmptySection
					title={isFiltering && logs.length > 0 ? 'No Matches' : 'Waiting for Logs'}
					systemImage={
						isFiltering && logs.length > 0
							? 'magnifyingglass'
							: diagnosticsSections.logs.systemImage
					}
				/>
			) : (
				<Section>
					<List.ForEach data={rows} keyExtractor={(row) => String(row.id)} estimatedItemSize={72}>
						{({ item }) => <LogRow row={item} />}
					</List.ForEach>
				</Section>
			)}
		</SectionList>
	);
}

function LogsToolbar({ model }: SectionProps) {
	const accent = useAccentColor();
	return (
		<AppToolbar placement="right" tintColor={accent}>
			<Stack.Toolbar.Menu
				icon={
					model.logLevel === 'all'
						? 'line.3.horizontal.decrease.circle'
						: 'line.3.horizontal.decrease.circle.fill'
				}
				accessibilityLabel="Log options"
			>
				<Stack.Toolbar.Menu inline title="Level">
					{logLevelFilters.map((filter) => (
						<Stack.Toolbar.MenuAction
							key={filter.value}
							isOn={model.logLevel === filter.value}
							onPress={() => model.setLogLevel(filter.value)}
						>
							{filter.title}
						</Stack.Toolbar.MenuAction>
					))}
				</Stack.Toolbar.Menu>
				<Stack.Toolbar.MenuAction icon="trash" destructive onPress={model.clearLogs}>
					Clear
				</Stack.Toolbar.MenuAction>
			</Stack.Toolbar.Menu>
		</AppToolbar>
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
	return (
		<>
			<Stack.Screen
				options={{
					title: diagnosticsSections[section].title,
					headerLargeTitleEnabled: false,
					headerSearchBarOptions:
						section === 'logs'
							? {
									placeholder: 'Search logs',
									hideWhenScrolling: false,
									onChangeText: (event) => setSearchText(event.nativeEvent.text),
									onCancelButtonPress: () => setSearchText('')
								}
							: undefined
				}}
			/>
			{model.showsPause ? <PauseToolbar store={model.store} /> : null}
			{section === 'logs' ? <LogsToolbar model={model} /> : null}
			<Host style={{ flex: 1 }}>
				<SectionContent model={model} />
			</Host>
		</>
	);
}
