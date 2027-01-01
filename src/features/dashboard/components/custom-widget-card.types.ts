import type { CustomWidget } from '../custom-widgets';
import type { AllEnvironmentsDashboardModel } from '../use-all-environments-dashboard';
import type { AllEnvironmentsDashboardProps } from './all-environments-dashboard.types';

export type CustomWidgetProps = {
	widget: CustomWidget;
	model: AllEnvironmentsDashboardModel;
} & Pick<
	AllEnvironmentsDashboardProps,
	'onOpenTab' | 'onOpenResource' | 'onOpenLogs' | 'onOpenEnvironment'
>;
