import { Pressable, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';

import { errorBannerAccessibilityPrefix, type ErrorBannerProps } from './error-banner.types';
import { m3 } from './material-colors';
import { m3Type } from './type-scale';

export function ErrorBanner({ message, severity = 'error', retry, action }: ErrorBannerProps) {
	const container = severity === 'error' ? m3.errorContainer : `${systemColors.orange}26`;
	const content = severity === 'error' ? m3.onErrorContainer : colors.label;
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'flex-start',
				gap: 12,
				padding: 12,
				borderRadius: Radius.nested,
				backgroundColor: container
			}}
		>
			<Icon
				name="exclamationmark.triangle.fill"
				size={20}
				color={severity === 'error' ? m3.error : systemColors.orange}
			/>
			<View style={{ flex: 1 }}>
				<Text
					accessibilityLabel={errorBannerAccessibilityPrefix[severity] + message}
					style={[m3Type.bodyMedium, { color: content }]}
				>
					{message}
				</Text>
				{action ? (
					<Pressable
						onPress={action.onPress}
						accessibilityRole="button"
						style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' }}
					>
						<Text
							style={[m3Type.labelLarge, { color: severity === 'error' ? m3.error : m3.primary }]}
						>
							{action.title}
						</Text>
					</Pressable>
				) : null}
			</View>
			{retry ? (
				<Pressable onPress={retry} accessibilityRole="button" hitSlop={14}>
					<Text
						style={[m3Type.labelLarge, { color: severity === 'error' ? m3.error : m3.primary }]}
					>
						Retry
					</Text>
				</Pressable>
			) : null}
		</View>
	);
}
