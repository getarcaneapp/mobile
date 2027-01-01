import type { ReactNode } from 'react';

import type { GlanceWidget } from '../dashboard-glance';
import type { DashboardWidgetAppearance } from '../dashboard-widgets';

export type WidgetCardProps = {
	appearance: DashboardWidgetAppearance;
	accessory?: ReactNode;
	onOpen?: () => void;
	children?: ReactNode;
};

export type GlancePanelProps = {
	appearance: DashboardWidgetAppearance;
	widget: GlanceWidget;
	accessory?: ReactNode;
	onPress?: () => void;
};

export type StatTileProps = {
	appearance: DashboardWidgetAppearance;
	value: string | undefined;
	detail: string;
	loading?: boolean;
	onPress?: () => void;
};

export type WidgetRowsProps<T> = {
	items: readonly T[];
	keyFor: (item: T) => string;
	labelFor?: (item: T) => string;
	onPress?: (item: T) => void;
	children: (item: T) => ReactNode;
};

export const glanceChartHeight = (showsTime: boolean | undefined) => (showsTime ? 132 : 96);
