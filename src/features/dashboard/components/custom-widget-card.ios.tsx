import { Button, HStack, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	background,
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	shapes
} from '@expo/ui/swift-ui/modifiers';

import type { LogViewerLine } from '@/stores/log-viewer-store';
import { systemColors, withOpacity, type SystemColorName } from '@/theme/colors';
import { useIsDark } from '@/ui/components/accessibility';
import { CachedAsyncImageSwiftUI } from '@/ui/components/cached-async-image-swiftui';
import { BigValue } from '@/ui/components/glance-card';
import { RowIcon } from '@/ui/components/row-icon';
import { Image } from '@/ui/components/swiftui-image';

import { customWidgetAppearance, type CustomWidget } from '../custom-widgets';
import { displayName } from '../dashboard-logic';
import {
	useAgentGlance,
	useContainerLogTail,
	useContainerStatsGlance,
	useResourceQuery,
	useResourceWidget,
	useWidgetTarget,
	type WidgetResourceTarget
} from '../use-custom-widgets';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { CustomWidgetProps } from './custom-widget-card.types';
import {
	Dot,
	GlancePanel,
	RowText,
	secondaryStyle,
	StatTile,
	TrailingCaption,
	WidgetCard,
	WidgetLoading,
	WidgetMessage,
	WidgetRows
} from './widget-card';

export function CustomStatTile({ widget, model, onOpenTab }: CustomWidgetProps) {
	const query = useResourceQuery(widget, model);
	const { kind } = query;
	return (
		<StatTile
			appearance={customWidgetAppearance(widget)}
			value={query.total}
			detail={
				query.total === undefined && query.message
					? query.message
					: (query.filterText ?? query.agentText)
			}
			loading={query.isLoading}
			onPress={kind ? () => onOpenTab(kind) : undefined}
		/>
	);
}

function QueryListWidget({ widget, model, onOpenTab, onOpenResource }: CustomWidgetProps) {
	const query = useResourceQuery(widget, model);
	const { kind } = query;
	return (
		<WidgetCard
			appearance={customWidgetAppearance(widget)}
			onOpen={kind ? () => onOpenTab(kind) : undefined}
		>
			{query.isLoading ? (
				<WidgetLoading />
			) : query.message ? (
				<WidgetMessage text={query.message} />
			) : (
				<>
					<BigValue value={{ amount: query.total ?? '—' }} caption={query.filterText ?? 'total'} />
					<WidgetRows
						items={query.rows}
						keyFor={(row) => row.key}
						labelFor={(row) => `${row.name}, ${row.status}`}
						onPress={onOpenResource}
					>
						{(row) => (
							<>
								<Dot color={row.tint ?? systemColors.gray} />
								<RowText
									title={row.name}
									agent={
										query.showsAgents
											? {
													name: model.environmentName(row.environmentID),
													color: model.environmentColor(row.environmentID)
												}
											: undefined
									}
								/>
								<Spacer minLength={8} />
								<TrailingCaption text={row.status} />
							</>
						)}
					</WidgetRows>
				</>
			)}
		</WidgetCard>
	);
}

type TargetProps = CustomWidgetProps & { target: WidgetResourceTarget };

const titled = (widget: CustomWidget, title: string | undefined) => {
	const appearance = customWidgetAppearance(widget);
	return { ...appearance, title: widget.title ?? title ?? appearance.title };
};

function ResourceWidget({ widget, target, onOpenResource }: TargetProps) {
	const isDark = useIsDark();
	const resource = useResourceWidget(target, isDark);
	const appearance = customWidgetAppearance(widget);
	const { detail } = resource;
	return (
		<WidgetCard
			appearance={appearance}
			onOpen={detail ? () => onOpenResource({ ...target, name: detail.name }) : undefined}
		>
			{!detail ? (
				resource.error ? (
					<WidgetMessage text={resource.error} />
				) : (
					<WidgetLoading />
				)
			) : (
				<HStack spacing={12}>
					<CachedAsyncImageSwiftUI
						url={resource.iconURL}
						size={40}
						tiled
						fallback={
							<RowIcon
								systemImage={appearance.systemImage}
								tint={systemColors[appearance.tint]}
								size={40}
							/>
						}
					/>
					<VStack alignment="leading" spacing={2} modifiers={[accessibilityElement('combine')]}>
						<Text modifiers={[font({ textStyle: 'headline', design: 'rounded' }), lineLimit(1)]}>
							{detail.name}
						</Text>
						<Text
							modifiers={[
								font({ textStyle: 'subheadline' }),
								foregroundStyle(resource.statusTint ?? secondaryStyle),
								lineLimit(1)
							]}
						>
							{resource.status ?? ''}
						</Text>
					</VStack>
					<Spacer minLength={8} />
					{resource.runningAction ? (
						<ProgressView />
					) : (
						resource.actions.map((action) => (
							<Button
								key={action.id}
								onPress={action.run}
								modifiers={[
									buttonStyle('borderless'),
									accessibilityLabel(`${action.title} ${detail.name}`)
								]}
							>
								<ZStack
									modifiers={[
										frame({ width: 36, height: 36 }),
										background(withOpacity('#8E8E93', 0.16), shapes.circle()),
										contentShape(shapes.circle())
									]}
								>
									<Image
										systemName={action.systemImage}
										modifiers={[font({ size: 14, weight: 'semibold' })]}
									/>
								</ZStack>
							</Button>
						))
					)}
				</HStack>
			)}
		</WidgetCard>
	);
}

function ContainerStatsWidget({ widget, target, onOpenResource }: TargetProps) {
	const { name, glance } = useContainerStatsGlance(target);
	return (
		<GlancePanel
			appearance={titled(widget, name)}
			widget={glance}
			onPress={name ? () => onOpenResource({ ...target, name }) : undefined}
		/>
	);
}

const severityTint = {
	error: 'red',
	warning: 'orange',
	debug: undefined,
	standard: undefined
} as const;

function LogLine({ entry }: { entry: LogViewerLine }) {
	const tint = severityTint[entry.presentation.severity];
	const base =
		tint !== undefined
			? systemColors[tint]
			: entry.presentation.severity === 'debug'
				? secondaryStyle
				: 'primary';
	const modifiers = [
		font({ textStyle: 'caption2', design: 'monospaced' as const }),
		lineLimit(2),
		frame({ maxWidth: Infinity, alignment: 'leading' as const })
	];
	if (!entry.spans)
		return <Text modifiers={[...modifiers, foregroundStyle(base)]}>{entry.line.text || ' '}</Text>;
	return (
		<Text modifiers={modifiers}>
			{entry.spans.map((span, index) => (
				<Text
					key={index}
					modifiers={[
						foregroundStyle(
							span.color
								? span.color.startsWith('#')
									? span.color
									: systemColors[span.color as SystemColorName]
								: span.isDim
									? secondaryStyle
									: base
						)
					]}
				>
					{span.text}
				</Text>
			))}
		</Text>
	);
}

function ContainerLogsWidget({ widget, target, onOpenLogs }: TargetProps) {
	const logs = useContainerLogTail(target);
	return (
		<WidgetCard
			appearance={titled(widget, logs.name)}
			onOpen={() => onOpenLogs(target.environmentID, target.resourceID, logs.name)}
		>
			{logs.isLoading ? (
				<WidgetLoading />
			) : logs.message ? (
				<WidgetMessage text={logs.message} />
			) : (
				<VStack alignment="leading" spacing={4}>
					{logs.lines.map((entry) => (
						<LogLine key={entry.id} entry={entry} />
					))}
				</VStack>
			)}
		</WidgetCard>
	);
}

function AgentWidget({
	widget,
	environment,
	onOpenEnvironment
}: CustomWidgetProps & { environment: Environment }) {
	return (
		<GlancePanel
			appearance={titled(widget, displayName(environment))}
			widget={useAgentGlance(environment)}
			onPress={() => onOpenEnvironment(environment)}
		/>
	);
}

function TargetWidget(props: CustomWidgetProps) {
	const { widget, model } = props;
	const resolved = useWidgetTarget(widget, model);
	if (resolved.status === 'unavailable')
		return (
			<WidgetCard appearance={customWidgetAppearance(widget)}>
				<WidgetMessage text={resolved.message} />
			</WidgetCard>
		);
	const { environment, resourceID } = resolved;
	if (widget.type === 'environment') return <AgentWidget {...props} environment={environment} />;
	const target: WidgetResourceTarget = {
		kind: widget.config.resourceKind === 'projects' ? 'projects' : 'containers',
		environmentID: environment.id,
		resourceID
	};
	const key = `${target.environmentID}/${resourceID}`;
	if (widget.type === 'containerStats')
		return <ContainerStatsWidget key={key} {...props} target={target} />;
	if (widget.type === 'containerLogs')
		return <ContainerLogsWidget key={key} {...props} target={target} />;
	return <ResourceWidget key={key} {...props} target={target} />;
}

export function CustomPanel(props: CustomWidgetProps) {
	return props.widget.type === 'resourceQuery' ? (
		<QueryListWidget {...props} />
	) : (
		<TargetWidget {...props} />
	);
}
