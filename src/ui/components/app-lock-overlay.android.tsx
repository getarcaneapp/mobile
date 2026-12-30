import { router, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { biometryTitle } from '@/core/app-lock/app-lock-policy';
import { useAppLock } from '@/core/app-lock/app-lock-store';
import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { ArcaneLogoStatic } from '@/ui/components/arcane-logo-trace';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

export function AppLockOverlay() {
	const accent = useAccentColor();
	const isLocked = useAppLock((s) => s.isLocked);
	const isCovered = useAppLock((s) => s.isCovered);
	const canRetry = useAppLock((s) => s.canRetry);
	const biometry = useAppLock((s) => s.biometry);
	const unlock = useAppLock((s) => s.unlock);
	const keepsScreen = (useSegments() as string[]).includes('authenticator-app');
	useEffect(() => {
		if (isLocked && !keepsScreen && router.canDismiss()) router.dismissAll();
	}, [isLocked, keepsScreen]);
	if (!isLocked && !isCovered) return null;
	return (
		<View
			style={[
				StyleSheet.absoluteFill,
				{
					backgroundColor: colors.systemBackground,
					alignItems: 'center',
					justifyContent: 'center',
					gap: 16,
					padding: 32
				}
			]}
		>
			<ArcaneLogoStatic width={84} color={accent} />
			<Text style={[m3Type.headlineSmall, { color: colors.label }]}>Arcane is locked</Text>
			{isLocked && canRetry ? (
				<Pressable
					onPress={() => void unlock()}
					accessibilityRole="button"
					android_ripple={{ color: m3.onPrimary, borderless: false }}
					style={{
						marginTop: 8,
						height: 48,
						paddingHorizontal: 24,
						borderRadius: 24,
						overflow: 'hidden',
						flexDirection: 'row',
						alignItems: 'center',
						gap: 8,
						backgroundColor: m3.primary
					}}
				>
					<Icon name="lock.open.fill" size={18} color={m3.onPrimary} />
					<Text style={[m3Type.labelLarge, { color: m3.onPrimary }]}>
						{`Unlock with ${biometryTitle(biometry, 'android')}`}
					</Text>
				</Pressable>
			) : null}
		</View>
	);
}
