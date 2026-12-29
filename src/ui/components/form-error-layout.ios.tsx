import { ScrollView, VStack } from '@expo/ui/swift-ui';
import { frame, onGeometryChange, padding } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';

import { ErrorBanner } from './error-banner';
import type { ErrorBannerAction } from './error-banner.types';
import type { FormErrorLayoutProps } from './form-error-layout.types';
import { StaggeredReveal } from './swiftui-motion';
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
	const [height, setHeight] = useState(0);
	const banner = (
		<VStack
			modifiers={[
				padding({ horizontal: 16, vertical: 8 }),
				onGeometryChange((geometry) => setHeight(geometry.height))
			]}
		>
			<ErrorBanner message={message} action={action} />
		</VStack>
	);
	return (
		<StaggeredReveal index={0}>
			{height > maximumHeight ? (
				<ScrollView modifiers={[frame({ height: maximumHeight })]}>{banner}</ScrollView>
			) : (
				banner
			)}
		</StaggeredReveal>
	);
}

export function FormErrorLayout({
	error,
	action,
	announces = true,
	children
}: FormErrorLayoutProps) {
	return (
		<VStack spacing={0}>
			{error.message !== undefined ? (
				<PinnedFormError
					key={error.attempt}
					message={error.message}
					action={action}
					announces={announces}
				/>
			) : null}
			{children}
		</VStack>
	);
}
