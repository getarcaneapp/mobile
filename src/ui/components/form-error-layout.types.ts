import type { ReactNode } from 'react';

import type { ErrorBannerAction } from './error-banner.types';
import type { FormError } from './form-error-state';

export type FormErrorLayoutProps = {
	error: FormError;
	action?: ErrorBannerAction;
	announces?: boolean;
	children: ReactNode;
};
