import {
	Button,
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
	accessibilityAddTraits,
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	listStyle,
	monospacedDigit,
	padding,
	refreshable,
	rotationEffect,
	shapes,
	textSelection,
	tint as tintModifier,
	truncationMode
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';

import { formatCount } from '@/core/number-formatting';
import { pluralCount } from '@/core/plural';
import type { ActorDiagnostics, ActorTypeInfo } from '@/sdk/models/diagnostics/Diagnostics';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { AppToolbar } from '@/ui/app-toolbar';
import { SegmentDot, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal, type BarSegment } from '@/ui/charts/segmented-bar.types';
import { useReduceMotion } from '@/ui/components/accessibility';
import { BigValue } from '@/ui/components/glance-card';
import { RowIcon } from '@/ui/components/row-icon';
import { Image } from '@/ui/components/swiftui-image';
import { motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Host } from '@/ui/host';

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
	splitFunctionName,
	stackFrames,
	type DiagnosticLogRow,
	type GoroutineGroupRow
} from './diagnostics-model';
import {
	LiveChartView,
	PauseChart,
	PauseToolbar,
	secondaryStyle,
	StatusSymbol,
	tertiaryStyle,
	ValueRows
} from './diagnostics-parts';
import {
	copyStack,
	useDiagnosticsSection,
	useDiagnosticsValue,
	useLivePoints,
	type DiagnosticsSectionModel
} from './use-diagnostics';

type SectionProps = { model: DiagnosticsSectionModel };

const caption = (weight?: 'medium' | 'semibold') => font({ textStyle: 'caption', weight });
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

function DisclosureIndicator({ isExpanded }: { isExpanded: boolean }) {
	const reduceMotion = useReduceMotion();
	return (
		<Image
			systemName="chevron.right"
			modifiers={[
				font({ textStyle: 'footnote', weight: 'semibold' }),
				foregroundStyle(tertiaryStyle),
				rotationEffect(isExpanded ? 90 : 0),
				...motionAwareAnimation(Motion.state, isExpanded, reduceMotion),
				accessibilityHidden(true)
			]}
		/>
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
	const points = useLivePoints(model.store, 'heapInUse');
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
					</Section>
					<Section title="Heap">
						{segments.length > 0 ? (
							<VStack modifiers={[padding({ vertical: 6 })]}>
								<SegmentedBar segments={segments} height={16} />
							</VStack>
						) : null}
						{segments.map((segment) => (
							<SegmentRow key={segment.id} segment={segment} />
						))}
						<ValueRows rows={heapRows(memory)} />
					</Section>
					<Section title="Process">
						<ValueRows rows={processRows(memory)} />
					</Section>
				</>
			) : error ? null : (
				<LoadingSection />
			)}
		</SectionList>
	);
}

function PausesSection({ model }: SectionProps) {
	const gc = useDiagnosticsValue(model.store, (s) => s.snapshot?.gc);
	const memory = useDiagnosticsValue(model.store, (s) => s.snapshot?.memory);
	const error = useDiagnosticsValue(model.store, (s) => s.snapshotError);
	return (
		<SectionList model={model}>
			<ErrorSection message={error} />
			{gc && memory ? (
				<>
					<Section title="Recent Pauses">
						<VStack alignment="leading" spacing={14} modifiers={[padding({ vertical: 8 })]}>
							<BigValue value={measurePause(gc.recentPausesNs[0])} size="page" caption="latest" />
							<PauseChart pauses={gc.recentPausesNs} height={150} />
						</VStack>
						<ValueRows rows={pauseRows(gc.recentPausesNs)} />
					</Section>
					<Section title="Garbage Collector">
						<ValueRows rows={gcRows(gc, memory)} />
					</Section>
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

function ActorTypeRows({
	type,
	isExpanded,
	onToggle
}: {
	type: ActorTypeInfo;
	isExpanded: boolean;
	onToggle: () => void;
}) {
	const instances = type.instances.slice(0, maxListedActorInstances);
	const hidden = type.instances.length - instances.length;
	const hasFailures = type.deadJobs > 0;
	return (
		<>
			<Button
				onPress={onToggle}
				modifiers={[
					buttonStyle('plain'),
					...(isExpanded ? [accessibilityAddTraits(['isSelected'])] : [])
				]}
			>
				<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
					<RowIcon
						systemImage={hasFailures ? 'exclamationmark.triangle.fill' : 'gearshape.2'}
						tint={hasFailures ? systemColors.red : systemColors.purple}
						size={34}
					/>
					<VStack alignment="leading" spacing={2}>
						<Text modifiers={[lineLimit(1), truncationMode('middle')]}>
							{actorTypeName(type.actorType)}
						</Text>
						<Text modifiers={[caption(), foregroundStyle(secondaryStyle)]}>
							{hasFailures
								? `${formatCount(type.deadJobs)} failed · ${actorTypeSummary(type)}`
								: actorTypeSummary(type)}
						</Text>
					</VStack>
					<Spacer minLength={8} />
					<DisclosureIndicator isExpanded={isExpanded} />
				</HStack>
			</Button>
			{isExpanded ? (
				<>
					<Text modifiers={[monoCaption, foregroundStyle(secondaryStyle), textSelection(true)]}>
						{type.actorType}
					</Text>
					{type.recentFailures.map((failure) => (
						<VStack key={failure.jobId} alignment="leading" spacing={4}>
							<HStack spacing={6}>
								<StatusSymbol systemImage="xmark.octagon.fill" tint={systemColors.red} />
								<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' })]}>
									{failure.name || failure.actorId.slice(0, 12)}
								</Text>
							</HStack>
							<Text modifiers={[caption(), foregroundStyle(secondaryStyle)]}>
								{`${failure.method} · ${formatCount(failure.attempts)} attempts · ${formatDiagnosticTime(failure.failedAt)}`}
							</Text>
							{failure.lastError ? (
								<Text modifiers={[monoCaption, textSelection(true)]}>{failure.lastError}</Text>
							) : null}
						</VStack>
					))}
					<ValueRows rows={actorTypeCounts(type)} />
					{instances.map((instance) => (
						<VStack key={instance.actorId} alignment="leading" spacing={2}>
							<HStack>
								<Text modifiers={[font({ textStyle: 'subheadline' }), lineLimit(1)]}>
									{instance.name || instance.actorId.slice(0, 12)}
								</Text>
								<Spacer minLength={8} />
								<Text modifiers={[caption(), foregroundStyle(secondaryStyle)]}>
									{formatDiagnosticTime(instance.activatedAt)}
								</Text>
							</HStack>
							<Text
								modifiers={[
									monoSmall,
									foregroundStyle(secondaryStyle),
									lineLimit(1),
									truncationMode('middle')
								]}
							>
								{instance.actorId}
							</Text>
						</VStack>
					))}
					{hidden > 0 ? (
						<Text modifiers={[caption(), foregroundStyle(secondaryStyle)]}>
							{`${formatCount(hidden)} more active`}
						</Text>
					) : null}
				</>
			) : null}
		</>
	);
}

function ActorEnvironment({
	environment,
	model
}: SectionProps & { environment: ActorDiagnostics }) {
	const title = environment.environmentName || environment.environmentId;
	if (environment.error || !environment.ready)
		return (
			<Section title={title}>
				<HStack spacing={10}>
					<StatusSymbol
						systemImage={environment.error ? 'exclamationmark.triangle.fill' : 'clock.fill'}
						tint={environment.error ? systemColors.red : systemColors.orange}
					/>
					<Text>{environment.error || 'Starting'}</Text>
				</HStack>
			</Section>
		);
	return (
		<Section title={title}>
			<LabeledContent label="Runs">
				<Text modifiers={[monospacedDigit()]}>{actorRunsSummary(environment.runs)}</Text>
			</LabeledContent>
			{environment.hosts.map((host) => (
				<LabeledContent key={host.hostId} label="Host">
					<Text modifiers={[monoCaption, lineLimit(1), truncationMode('middle')]}>
						{host.address}
					</Text>
				</LabeledContent>
			))}
			{environment.actorTypes.map((type) => {
				const id = `${environment.environmentId}:${type.actorType}`;
				return (
					<ActorTypeRows
						key={type.actorType}
						type={type}
						isExpanded={model.expanded.has(id)}
						onToggle={() => model.toggleExpanded(id)}
					/>
				);
			})}
		</Section>
	);
}

function ActorsSection({ model }: SectionProps) {
	const actors = useDiagnosticsValue(model.store, (s) => s.actors);
	const error = useDiagnosticsValue(model.store, (s) => s.actorsError);
	return (
		<SectionList model={model}>
			<ErrorSection message={error} />
			{!actors ? (
				error ? null : (
					<LoadingSection />
				)
			) : actors.length === 0 ? (
				<EmptySection title="No Actors" systemImage="server.rack" />
			) : (
				actors.map((environment) => (
					<ActorEnvironment
						key={environment.environmentId}
						environment={environment}
						model={model}
					/>
				))
			)}
		</SectionList>
	);
}

function GoroutineRow({
	row,
	largest,
	isExpanded,
	onToggle
}: {
	row: GoroutineGroupRow;
	largest: number;
	isExpanded: boolean;
	onToggle: () => void;
}) {
	const { group } = row;
	const { name, package: packageName } = splitFunctionName(group.label);
	return (
		<VStack alignment="leading" spacing={12}>
			<Button onPress={onToggle} modifiers={[buttonStyle('plain')]}>
				<VStack
					alignment="leading"
					spacing={8}
					modifiers={[
						padding({ vertical: 2 }),
						frame({ maxWidth: Infinity, alignment: 'leading' }),
						contentShape(shapes.rectangle())
					]}
				>
					<HStack spacing={10}>
						<VStack alignment="leading" spacing={2}>
							<Text
								modifiers={[
									font({ textStyle: 'subheadline', weight: 'semibold' }),
									...(isExpanded ? [] : [lineLimit(1), truncationMode('middle')])
								]}
							>
								{name}
							</Text>
							{packageName ? (
								<Text
									modifiers={[
										monoSmall,
										foregroundStyle(secondaryStyle),
										...(isExpanded ? [] : [lineLimit(1), truncationMode('head')])
									]}
								>
									{packageName}
								</Text>
							) : null}
						</VStack>
						<Spacer minLength={8} />
						<Text
							modifiers={[
								font({ textStyle: 'headline', design: 'rounded' }),
								monospacedDigit(),
								accessibilityLabel(pluralCount(group.count, 'goroutine'))
							]}
						>
							{formatCount(group.count)}
						</Text>
						<DisclosureIndicator isExpanded={isExpanded} />
					</HStack>
					<ProgressView
						value={largest > 0 ? group.count / largest : 0}
						modifiers={[tintModifier(systemColors.teal), accessibilityHidden(true)]}
					/>
				</VStack>
			</Button>
			{isExpanded && group.frames.length > 0 ? (
				<>
					{stackFrames(group).map((stackFrame) => (
						<VStack
							key={stackFrame.id}
							alignment="leading"
							spacing={2}
							modifiers={[accessibilityElement('combine')]}
						>
							<Text modifiers={[caption('semibold'), lineLimit(1), truncationMode('middle')]}>
								{stackFrame.name}
							</Text>
							<Text
								modifiers={[
									monoSmall,
									foregroundStyle(secondaryStyle),
									lineLimit(1),
									truncationMode('head')
								]}
							>
								{stackFrame.location}
							</Text>
						</VStack>
					))}
					<Button
						label="Copy Stack"
						systemImage="doc.on.doc"
						onPress={() => copyStack(group)}
						modifiers={[buttonStyle('borderless'), font({ textStyle: 'subheadline' })]}
					/>
				</>
			) : null}
		</VStack>
	);
}

function GoroutineSummary({ model }: SectionProps) {
	const runtime = useDiagnosticsValue(model.store, (s) => s.snapshot?.runtime);
	const points = useLivePoints(model.store, 'goroutines');
	if (!runtime) return null;
	return (
		<Section>
			<VStack alignment="leading" spacing={14} modifiers={[padding({ vertical: 8 })]}>
				<BigValue
					value={{ amount: formatCount(runtime.goroutines), unit: '' }}
					size="page"
					caption="running"
				/>
				<LiveChartView
					points={points}
					tint={systemColors.teal}
					height={120}
					formatTick={formatCount}
				/>
			</VStack>
			<ValueRows rows={goroutineFacts(runtime)} />
		</Section>
	);
}

function GoroutinesSection({ model }: SectionProps) {
	const profile = useDiagnosticsValue(model.store, (s) => s.goroutines);
	const error = useDiagnosticsValue(model.store, (s) => s.goroutinesError);
	const rows = filterGoroutineRows(goroutineRows(profile), model.searchText);
	const largest = profile?.groups[0]?.count ?? 0;
	const isSearching = model.searchText.trim() !== '';
	return (
		<SectionList model={model}>
			<ErrorSection message={error} />
			{isSearching ? null : <GoroutineSummary model={model} />}
			{!profile ? (
				error ? null : (
					<LoadingSection />
				)
			) : rows.length === 0 ? (
				<EmptySection title="No Matches" systemImage="magnifyingglass" />
			) : (
				<Section title="Call Stacks">
					<List.ForEach data={rows} keyExtractor={(row) => row.id} estimatedItemSize={72}>
						{({ item }) => (
							<GoroutineRow
								row={item}
								largest={largest}
								isExpanded={model.expanded.has(item.id)}
								onToggle={() => model.toggleExpanded(item.id)}
							/>
						)}
					</List.ForEach>
				</Section>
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
				<Text modifiers={[caption(), monospacedDigit(), foregroundStyle(tertiaryStyle)]}>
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
	return (
		<>
			<Stack.Screen
				options={{
					title: diagnosticsSections[section].title,
					headerLargeTitleEnabled: false,
					headerSearchBarOptions: isSearchable
						? {
								placeholder: section === 'logs' ? 'Search logs' : 'Search functions and files',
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
