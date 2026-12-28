import { Stack } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { pluralCount } from '@/core/plural';
import { SectionTitle } from '@/features/networks/android-parts';
import type { ActorDiagnostics, ActorTypeInfo } from '@/sdk/models/diagnostics/Diagnostics';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';
import { colors, systemColors, withOpacity } from '@/theme/colors';
import { ErrorBanner } from '@/ui/components/error-banner';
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

import { M3Section, ValueRow } from '../shared/android-material';
import type { AndroidToolbarItem } from '../shared/android-toolbar';
import {
	actorRunsSummary,
	actorTypeCounts,
	actorTypeName,
	actorTypeSummary,
	connectionKindStyle,
	connectionLines,
	connectionSegments,
	diagnosticsSections,
	filterGoroutineRows,
	filterLogRows,
	formatAge,
	formatBytes,
	formatCount,
	formatDiagnosticTime,
	gcRows,
	goroutineFacts,
	goroutineRows,
	heapRows,
	heapSegments,
	logLevelFilters,
	logTimeLabel,
	logTone,
	logToneStyle,
	maxListedActorInstances,
	measureBytes,
	measurePause,
	pauseRows,
	processRows,
	segmentTotal,
	splitFunctionName,
	stackFrames,
	type BarSegment,
	type DiagnosticLogRow,
	type DiagnosticRow,
	type GoroutineGroupRow
} from './diagnostics-model';
import {
	BigValue,
	DiagnosticsToolbar,
	PauseChart,
	SegmentDot,
	SegmentedBar,
	useRefreshControl
} from './android-parts';
import { LiveChart } from './live-chart';
import {
	copyStack,
	useDiagnosticsSection,
	useDiagnosticsValue,
	useLivePoints,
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

function ValueRows({ rows }: { rows: readonly DiagnosticRow[] }) {
	return rows.map((row) => <ValueRow key={row.label} title={row.label} value={row.value} />);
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
	const points = useLivePoints(model.store, 'heapInUse');
	const segments = memory ? heapSegments(memory) : [];
	return (
		<SnapshotPage model={model}>
			{memory ? (
				<>
					<M3Section>
						<View style={{ padding: 20, gap: 16 }}>
							<BigValue value={measureBytes(memory.heapInuse)} caption="in use" size={45} />
							<LiveChart
								points={points}
								tint={systemColors.indigo}
								height={190}
								formatTick={formatBytes}
							/>
						</View>
					</M3Section>
					<M3Section title="Heap">
						{segments.length > 0 ? (
							<View style={{ padding: 16 }}>
								<SegmentedBar segments={segments} height={16} />
							</View>
						) : null}
						{segments.map((segment) => (
							<SegmentRow key={segment.id} segment={segment} />
						))}
						<ValueRows rows={heapRows(memory)} />
					</M3Section>
					<M3Section title="Process">
						<ValueRows rows={processRows(memory)} />
					</M3Section>
				</>
			) : null}
		</SnapshotPage>
	);
}

function PausesSection({ model }: SectionProps) {
	const gc = useDiagnosticsValue(model.store, (s) => s.snapshot?.gc);
	const memory = useDiagnosticsValue(model.store, (s) => s.snapshot?.memory);
	return (
		<SnapshotPage model={model}>
			{gc && memory ? (
				<>
					<M3Section title="Recent Pauses">
						<View style={{ padding: 20, gap: 16 }}>
							<BigValue value={measurePause(gc.recentPausesNs[0])} caption="latest" size={45} />
							<PauseChart pauses={gc.recentPausesNs} height={150} />
						</View>
						<ValueRows rows={pauseRows(gc.recentPausesNs)} />
					</M3Section>
					<M3Section title="Garbage Collector">
						<ValueRows rows={gcRows(gc, memory)} />
					</M3Section>
				</>
			) : null}
		</SnapshotPage>
	);
}

type EntryKind =
	| { kind: 'title'; title: string }
	| { kind: 'value'; row: DiagnosticRow }
	| { kind: 'connection'; connection: WebSocketConnectionInfo; age: string }
	| { kind: 'status'; message: string; isError: boolean }
	| { kind: 'actorType'; id: string; actor: ActorTypeInfo; isExpanded: boolean }
	| { kind: 'instance'; title: string; detail: string; time: string }
	| { kind: 'failure'; title: string; subtitle: string; detail?: string }
	| { kind: 'note'; message: string }
	| { kind: 'goroutine'; row: GoroutineGroupRow; share: number; isExpanded: boolean }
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

function actorTypeRows(
	environmentID: string,
	type: ActorTypeInfo,
	expanded: ReadonlySet<string>
): Row[] {
	const id = `${environmentID}:${type.actorType}`;
	const isExpanded = expanded.has(id);
	const header: Row = { key: `type-${id}`, kind: 'actorType', id, actor: type, isExpanded };
	if (!isExpanded) return [header];
	const instances = type.instances.slice(0, maxListedActorInstances);
	const hidden = type.instances.length - instances.length;
	return [
		header,
		{ key: `name-${id}`, kind: 'note', message: type.actorType },
		...type.recentFailures.map((failure): Row => ({
			key: `failure-${id}-${failure.jobId}`,
			kind: 'failure',
			title: failure.name || failure.actorId.slice(0, 12),
			subtitle: `${failure.method} · ${formatCount(failure.attempts)} attempts · ${formatDiagnosticTime(failure.failedAt)}`,
			detail: failure.lastError
		})),
		...actorTypeCounts(type).map((row): Row => ({
			key: `count-${id}-${row.label}`,
			kind: 'value',
			row
		})),
		...instances.map((instance): Row => ({
			key: `instance-${id}-${instance.actorId}`,
			kind: 'instance',
			title: instance.name || instance.actorId.slice(0, 12),
			detail: instance.actorId,
			time: formatDiagnosticTime(instance.activatedAt)
		})),
		...(hidden > 0
			? [
					{
						key: `more-${id}`,
						kind: 'note',
						message: `${formatCount(hidden)} more active`
					} satisfies Row
				]
			: [])
	];
}

function environmentRows(environment: ActorDiagnostics, expanded: ReadonlySet<string>): Row[] {
	const id = environment.environmentId;
	if (environment.error || !environment.ready)
		return [
			{
				key: `status-${id}`,
				kind: 'status',
				message: environment.error || 'Starting',
				isError: !!environment.error
			}
		];
	return [
		{
			key: `runs-${id}`,
			kind: 'value',
			row: { label: 'Runs', value: actorRunsSummary(environment.runs) }
		},
		...environment.hosts.map((host): Row => ({
			key: `host-${id}-${host.hostId}`,
			kind: 'value',
			row: { label: 'Host', value: host.address }
		})),
		...environment.actorTypes.flatMap((type) => actorTypeRows(id, type, expanded))
	];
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

function ActorTypeRow({
	actor,
	isExpanded,
	onToggle
}: {
	actor: ActorTypeInfo;
	isExpanded: boolean;
	onToggle: () => void;
}) {
	const hasFailures = actor.deadJobs > 0;
	return (
		<Pressable
			onPress={onToggle}
			accessibilityRole="button"
			accessibilityState={{ expanded: isExpanded }}
			android_ripple={{ color: colors.separator as string }}
			style={{ ...rowStyle, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 72 }}
		>
			<RowIcon
				systemImage={hasFailures ? 'exclamationmark.triangle.fill' : 'gearshape.2'}
				tint={hasFailures ? systemColors.red : systemColors.purple}
				size={40}
			/>
			<View style={{ flex: 1, gap: 2 }}>
				<Text
					numberOfLines={1}
					ellipsizeMode="middle"
					style={[m3Type.bodyLarge, { color: colors.label }]}
				>
					{actorTypeName(actor.actorType)}
				</Text>
				<Text
					style={[m3Type.bodyMedium, { color: hasFailures ? m3.error : colors.secondaryLabel }]}
				>
					{hasFailures
						? `${formatCount(actor.deadJobs)} failed · ${actorTypeSummary(actor)}`
						: actorTypeSummary(actor)}
				</Text>
			</View>
			<Icon
				name={isExpanded ? 'chevron.up' : 'chevron.down'}
				size={24}
				color={colors.secondaryLabel}
			/>
		</Pressable>
	);
}

function GoroutineRow({
	row,
	share,
	isExpanded,
	onToggle
}: {
	row: GoroutineGroupRow;
	share: number;
	isExpanded: boolean;
	onToggle: () => void;
}) {
	const { group } = row;
	const { name, package: packageName } = splitFunctionName(group.label);
	const tint = systemColors.teal;
	return (
		<View>
			<Pressable
				onPress={onToggle}
				accessibilityRole="button"
				accessibilityState={{ expanded: isExpanded }}
				android_ripple={{ color: colors.separator as string }}
				style={{ ...rowStyle, gap: 10 }}
			>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
					<View style={{ flex: 1, gap: 2 }}>
						<Text
							numberOfLines={isExpanded ? undefined : 1}
							ellipsizeMode="middle"
							style={[m3Type.titleSmall, { color: colors.label }]}
						>
							{name}
						</Text>
						{packageName ? (
							<Text
								numberOfLines={isExpanded ? undefined : 1}
								ellipsizeMode="head"
								style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}
							>
								{packageName}
							</Text>
						) : null}
					</View>
					<Text
						accessibilityLabel={pluralCount(group.count, 'goroutine')}
						style={[m3Type.titleMedium, { color: colors.label, fontVariant: ['tabular-nums'] }]}
					>
						{formatCount(group.count)}
					</Text>
					<Icon
						name={isExpanded ? 'chevron.up' : 'chevron.down'}
						size={24}
						color={colors.secondaryLabel}
					/>
				</View>
				<View
					importantForAccessibility="no-hide-descendants"
					style={{ height: 4, borderRadius: 2, backgroundColor: withOpacity(tint, 0.18) }}
				>
					<View
						style={{
							width: `${Math.max(1, share * 100)}%`,
							height: 4,
							borderRadius: 2,
							backgroundColor: tint
						}}
					/>
				</View>
			</Pressable>
			{isExpanded && group.frames.length > 0 ? (
				<View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}>
					{stackFrames(group).map((frame) => (
						<View key={frame.id} accessible style={{ gap: 2 }}>
							<Text
								numberOfLines={1}
								ellipsizeMode="middle"
								style={[m3Type.labelMedium, { color: colors.label }]}
							>
								{frame.name}
							</Text>
							<Text
								numberOfLines={1}
								ellipsizeMode="head"
								style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}
							>
								{frame.location}
							</Text>
						</View>
					))}
					<Pressable
						onPress={() => copyStack(group)}
						accessibilityRole="button"
						android_ripple={{ color: colors.separator as string }}
						style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 }}
					>
						<Icon name="doc.on.doc" size={18} color={m3.primary} />
						<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Copy Stack</Text>
					</Pressable>
				</View>
			) : null}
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

function renderEntry(entry: Entry, model: DiagnosticsSectionModel): ReactNode {
	switch (entry.kind) {
		case 'title':
			return <SectionTitle title={entry.title} />;
		case 'value':
			return <ValueRow title={entry.row.label} value={entry.row.value} />;
		case 'connection':
			return <ConnectionRow connection={entry.connection} age={entry.age} />;
		case 'status':
			return (
				<View style={{ ...rowStyle, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
					<Icon
						name={entry.isError ? 'exclamationmark.triangle.fill' : 'clock.fill'}
						size={22}
						color={entry.isError ? m3.error : systemColors.orange}
					/>
					<Text style={[m3Type.bodyMedium, { flex: 1, color: colors.label }]}>{entry.message}</Text>
				</View>
			);
		case 'actorType':
			return (
				<ActorTypeRow
					actor={entry.actor}
					isExpanded={entry.isExpanded}
					onToggle={() => model.toggleExpanded(entry.id)}
				/>
			);
		case 'instance':
			return (
				<View style={{ ...rowStyle, gap: 2 }}>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
						<Text numberOfLines={1} style={[m3Type.bodyMedium, { flex: 1, color: colors.label }]}>
							{entry.title}
						</Text>
						<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{entry.time}</Text>
					</View>
					<Text
						numberOfLines={1}
						ellipsizeMode="middle"
						style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}
					>
						{entry.detail}
					</Text>
				</View>
			);
		case 'failure':
			return (
				<View style={{ ...rowStyle, gap: 4 }}>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
						<Icon name="xmark.octagon.fill" size={18} color={m3.error} />
						<Text style={[m3Type.titleSmall, { flex: 1, color: colors.label }]}>{entry.title}</Text>
					</View>
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{entry.subtitle}</Text>
					{entry.detail ? (
						<Text selectable style={[m3Type.bodySmall, mono, { color: colors.label }]}>
							{entry.detail}
						</Text>
					) : null}
				</View>
			);
		case 'note':
			return (
				<View style={rowStyle}>
					<Text selectable style={[m3Type.bodySmall, mono, { color: colors.secondaryLabel }]}>
						{entry.message}
					</Text>
				</View>
			);
		case 'goroutine':
			return (
				<GoroutineRow
					row={entry.row}
					share={entry.share}
					isExpanded={entry.isExpanded}
					onToggle={() => model.toggleExpanded(entry.row.id)}
				/>
			);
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
			extraData={model.expanded}
			renderEntry={(entry) => renderEntry(entry, model)}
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
					size={45}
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

function ActorsSection({ model }: SectionProps) {
	const actors = useDiagnosticsValue(model.store, (s) => s.actors);
	const error = useDiagnosticsValue(model.store, (s) => s.actorsError);
	const entries = (actors ?? []).flatMap((environment) => [
		titleEntry(
			`title-${environment.environmentId}`,
			environment.environmentName || environment.environmentId
		),
		...grouped(environmentRows(environment, model.expanded))
	]);
	return (
		<SectionList
			model={model}
			entries={entries}
			error={error}
			footer={
				!actors ? (
					error ? null : (
						<Loading />
					)
				) : actors.length === 0 ? (
					<UnavailableView title="No Actors" systemImage="server.rack" fills={false} />
				) : null
			}
		/>
	);
}

function GoroutineSummary({ model }: SectionProps) {
	const runtime = useDiagnosticsValue(model.store, (s) => s.snapshot?.runtime);
	const points = useLivePoints(model.store, 'goroutines');
	if (!runtime) return null;
	return (
		<M3Section>
			<View style={{ padding: 20, gap: 16 }}>
				<BigValue
					value={{ amount: formatCount(runtime.goroutines), unit: '' }}
					caption="running"
					size={45}
				/>
				<LiveChart points={points} tint={systemColors.teal} height={120} formatTick={formatCount} />
			</View>
			<ValueRows rows={goroutineFacts(runtime)} />
		</M3Section>
	);
}

function GoroutinesSection({ model }: SectionProps) {
	const profile = useDiagnosticsValue(model.store, (s) => s.goroutines);
	const error = useDiagnosticsValue(model.store, (s) => s.goroutinesError);
	const rows = filterGoroutineRows(goroutineRows(profile), model.searchText);
	const largest = profile?.groups[0]?.count ?? 0;
	const isSearching = model.searchText.trim() !== '';
	const entries =
		rows.length > 0
			? [
					titleEntry('stacks', 'Call Stacks'),
					...grouped(
						rows.map((row) => ({
							key: row.id,
							kind: 'goroutine',
							row,
							share: largest > 0 ? row.group.count / largest : 0,
							isExpanded: model.expanded.has(row.id)
						}))
					)
				]
			: [];
	return (
		<SectionList
			model={model}
			entries={entries}
			error={error}
			header={isSearching ? null : <GoroutineSummary model={model} />}
			footer={
				!profile ? (
					error ? null : (
						<Loading />
					)
				) : rows.length === 0 ? (
					<UnavailableView title="No Matches" systemImage="magnifyingglass" fills={false} />
				) : null
			}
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
		case 'gc':
			return <PausesSection model={model} />;
		case 'connections':
			return <ConnectionsSection model={model} />;
		case 'actors':
			return <ActorsSection model={model} />;
		case 'goroutines':
			return <GoroutinesSection model={model} />;
		case 'logs':
			return <LogsSection model={model} />;
	}
}

export function DiagnosticsSectionScreen() {
	const model = useDiagnosticsSection();
	const { section, setSearchText } = model;
	const isSearchable = section === 'goroutines' || section === 'logs';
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
					headerSearchBarOptions: isSearchable
						? {
								placeholder: section === 'logs' ? 'Search logs' : 'Search functions and files',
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
