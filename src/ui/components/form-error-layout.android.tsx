import { ScrollView, View } from 'react-native';

import { colors } from '@/theme/colors';

import { ErrorBanner } from './error-banner';
import type { ErrorBannerAction } from './error-banner.types';
import type { FormErrorLayoutProps } from './form-error-layout.types';
import { StaggeredRevealView } from './motion-views';
import { usePinnedFormError } from './use-pinned-form-error';

function PinnedFormError({
	message,
	action,
	announces
}: {
	message: string;
	action?: ErrorBannerAction;
	announces: boolean;
}) {
	const { maximumHeight } = usePinnedFormError(message, announces);
	return (
		<StaggeredRevealView index={0} style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
			<ScrollView
				style={{ maxHeight: maximumHeight, flexGrow: 0 }}
				keyboardShouldPersistTaps="handled"
			>
				<ErrorBanner message={message} action={action} />
			</ScrollView>
		</StaggeredRevealView>
	);
}

export function FormErrorLayout({
	error,
	action,
	announces = true,
	children
}: FormErrorLayoutProps) {
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			{error.message !== undefined ? (
				<PinnedFormError
					key={error.attempt}
					message={error.message}
					action={action}
					announces={announces}
				/>
			) : null}
			{children}
		</View>
	);
}
