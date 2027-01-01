import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { LogViewerLine } from '@/stores/log-viewer-store';
import { colors, systemColors, type SystemColorName } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { useIsDark } from '@/ui/components/accessibility';
import { CachedAsyncImage } from '@/ui/components/cached-async-image';
import { BigValue } from '@/ui/components/glance-card';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type, monoFamily } from '@/ui/components/type-scale';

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
import type { CustomWidgetProps } from './custom-widget-card.types';
import {
	Dot,
	GlancePanel,
	RowText,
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
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
					<CachedAsyncImage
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
					<View accessible style={{ flex: 1, gap: 2 }}>
						<Text numberOfLines={1} style={[m3Type.titleMedium, { color: colors.label }]}>
							{detail.name}
						</Text>
						<Text
							numberOfLines={1}
							style={[m3Type.bodyMedium, { color: resource.statusTint ?? colors.secondaryLabel }]}
						>
							{resource.status}
						</Text>
					</View>
					{resource.runningAction ? (
						<ActivityIndicator size="small" color={m3.primary} />
					) : (
						resource.actions.map((action) => (
							<Pressable
								key={action.id}
								onPress={action.run}
								hitSlop={4}
								accessibilityRole="button"
								accessibilityLabel={`${action.title} ${detail.name}`}
								android_ripple={{
									color: colors.separator as string,
									borderless: true,
									radius: 20
								}}
								style={{
									width: 40,
									height: 40,
									borderRadius: 20,
									alignItems: 'center',
									justifyContent: 'center',
									backgroundColor: m3.surfaceContainerHighest
								}}
							>
								<Icon name={action.systemImage} size={18} color={m3.onSurfaceVariant} />
							</Pressable>
						))
					)}
				</View>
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

function LogLine({ entry }: { entry: LogViewerLine }) {
	const { severity } = entry.presentation;
	const base =
		severity === 'error'
			? systemColors.red
			: severity === 'warning'
				? systemColors.orange
				: severity === 'debug'
					? colors.secondaryLabel
					: colors.label;
	return (
		<Text
			numberOfLines={2}
			style={{ fontFamily: monoFamily, fontSize: 11, lineHeight: 15, color: base }}
		>
			{entry.spans?.map((span, index) => (
				<Text
					key={index}
					style={
						span.color
							? {
									color: span.color.startsWith('#')
										? span.color
										: systemColors[span.color as SystemColorName]
								}
							: span.isDim
								? { color: colors.secondaryLabel }
								: undefined
					}
				>
					{span.text}
				</Text>
			)) ??
				(entry.line.text || ' ')}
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
				<View style={{ gap: 4 }}>
					{logs.lines.map((entry) => (
						<LogLine key={entry.id} entry={entry} />
					))}
				</View>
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
