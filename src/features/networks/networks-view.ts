import { systemImage, tabTitle } from '@/core/app-tab';
import type { ScrollableTabOption } from '@/ui/components/scrollable-tab-bar.types';

import type { NetworksListProps } from './use-networks-list';

export type NetworksView = 'networks' | 'topology';

export type NetworksScreenProps = NetworksListProps & {
	view: NetworksView | undefined;
	onViewChange: (view: NetworksView) => void;
};

export const networksViewOptions: ScrollableTabOption<NetworksView>[] = [
	{ value: 'networks', title: tabTitle.networks, systemImage: systemImage.networks },
	{
		value: 'topology',
		title: tabTitle.networkTopology,
		systemImage: systemImage.networkTopology
	}
];
