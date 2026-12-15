import { Button, HStack, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { buttonStyle, controlSize, font, frame, padding } from '@expo/ui/swift-ui/modifiers';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { biometryTitle } from '@/core/app-lock/app-lock-policy';
import { useAppLock } from '@/core/app-lock/app-lock-store';
import { Keys, useStoredBool, useStoredString } from '@/core/storage';
import { useAccentColor } from '@/theme/accent';
import { colorSchemeModeFrom } from '@/theme/color-scheme';
import { colors } from '@/theme/colors';
import { ArcaneLogoStatic } from '@/ui/components/arcane-logo-trace';
import { Image } from '@/ui/components/swiftui-image';
import { Host } from '@/ui/host';

import { ArcaneLockWindow } from '../../../modules/arcane-lock-window';

const unlockSymbol = {
	faceID: 'faceid',
	touchID: 'touchid',
	opticID: 'opticid',
	face: 'faceid',
	fingerprint: 'touchid',
	iris: 'opticid',
	none: 'lock.open.fill'
} as const;

export function AppLockOverlay() {
	return ArcaneLockWindow.isLinked ? <NativeLockWindow /> : <LockOverlayView />;
}

function NativeLockWindow() {
	const [enabled] = useStoredBool(Keys.appLockEnabled, false);
	const isLocked = useAppLock((s) => s.isLocked);
	const canRetry = useAppLock((s) => s.canRetry);
	const biometry = useAppLock((s) => s.biometry);
	const unlock = useAppLock((s) => s.unlock);
	const accent = useAccentColor();
	const [storedScheme] = useStoredString(Keys.colorScheme, 'system');
	const mode = colorSchemeModeFrom(storedScheme);
	useEffect(() => ArcaneLockWindow.addUnlockListener(() => void unlock()), [unlock]);
	useEffect(() => {
		ArcaneLockWindow.update({
			enabled,
			locked: isLocked,
			canRetry,
			buttonTitle: `Unlock with ${biometryTitle(biometry, 'ios')}`,
			symbol: unlockSymbol[biometry],
			tintHex: accent.startsWith('#') ? accent : undefined,
			colorScheme: mode === 'system' ? undefined : mode
		});
	}, [enabled, isLocked, canRetry, biometry, accent, mode]);
	return null;
}

function LockOverlayView() {
	const accent = useAccentColor();
	const isLocked = useAppLock((s) => s.isLocked);
	const isCovered = useAppLock((s) => s.isCovered);
	const canRetry = useAppLock((s) => s.canRetry);
	const biometry = useAppLock((s) => s.biometry);
	const unlock = useAppLock((s) => s.unlock);
	if (!isLocked && !isCovered) return null;
	return (
		<View style={[StyleSheet.absoluteFill, { backgroundColor: colors.systemBackground }]}>
			<Host style={{ flex: 1 }}>
				<VStack spacing={16} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
					<HStack modifiers={[frame({ width: 84, height: 84 })]}>
						<RNHostView matchContents>
							<ArcaneLogoStatic width={84} color={accent} />
						</RNHostView>
					</HStack>
					<Text modifiers={[font({ textStyle: 'title2', weight: 'semibold' })]}>
						Arcane Is Locked
					</Text>
					{isLocked && canRetry ? (
						<Button
							onPress={() => void unlock()}
							modifiers={[buttonStyle('glassProminent'), controlSize('large'), padding({ top: 8 })]}
						>
							<Image systemName={unlockSymbol[biometry]} />
							<Text>{`Unlock with ${biometryTitle(biometry, 'ios')}`}</Text>
						</Button>
					) : null}
				</VStack>
			</Host>
		</View>
	);
}
