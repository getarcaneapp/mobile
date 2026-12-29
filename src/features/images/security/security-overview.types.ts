import type { ReactElement } from 'react';
import type { RefreshControlProps } from 'react-native';

import type { AllVulnerabilitiesModel } from './use-all-vulnerabilities';

export type SecurityOverviewProps = {
	model: AllVulnerabilitiesModel;
	refreshControl?: ReactElement<RefreshControlProps>;
};

export const severityChartHeight = 120;
export const trendCardHeight = 96;
export const scoreRingSize = 128;
export const tileRingSize = 44;
