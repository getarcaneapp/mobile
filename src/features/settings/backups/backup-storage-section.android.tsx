import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup, MaterialListItem, MaterialSectionHeader } from '@/ui/material/list';

import type { BackupStorageModel } from './use-backup-storage';

function RefreshButton({ model }: { model: BackupStorageModel }) {
	if (model.refreshing) return <ActivityIndicator color={m3.primary} />;
	return (
		<Pressable
			onPress={model.refresh}
			accessibilityRole="button"
			accessibilityLabel="Refresh storage figures"
			hitSlop={8}
			android_ripple={{ color: colors.separator as string, borderless: true, radius: 20 }}
			style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
		>
			<Icon name="arrow.clockwise" size={22} color={colors.secondaryLabel} />
		</Pressable>
	);
}

function StoredBar({ fraction }: { fraction: number }) {
	return (
		<View
			style={{
				flexDirection: 'row',
				height: 8,
				borderRadius: 4,
				overflow: 'hidden',
				backgroundColor: m3.primaryContainer
			}}
		>
			<View style={{ flex: fraction, backgroundColor: m3.primary }} />
			<View style={{ flex: Math.max(0, 1 - fraction) }} />
		</View>
	);
}

export function BackupStorageSection({ model }: { model: BackupStorageModel }) {
	const [expanded, setExpanded] = useState(false);
	if (!model.visible) return null;
	const summary = model.summary;
	return (
		<View>
			<MaterialSectionHeader title="Backup Storage" />
			<MaterialListGroup>
				{summary === undefined ? (
					<View
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 12,
							paddingLeft: 16,
							paddingRight: 8,
							minHeight: 56
						}}
					>
						<Icon name="exclamationmark.triangle.fill" size={20} color={systemColors.orange} />
						<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>
							Storage figures are unavailable
						</Text>
						<RefreshButton model={model} />
					</View>
				) : (
					<View style={{ paddingLeft: 16, paddingRight: 8, paddingVertical: 12, gap: 10 }}>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
							<View accessible style={{ flex: 1, gap: 2 }}>
								<Text
									style={[
										summary.isEmpty ? m3Type.titleLarge : m3Type.headlineSmall,
										{
											color: summary.isEmpty ? colors.secondaryLabel : colors.label,
											fontVariant: ['tabular-nums']
										}
									]}
								>
									{summary.headline}
								</Text>
								<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
									{summary.caption}
								</Text>
							</View>
							<RefreshButton model={model} />
						</View>
						{!summary.isEmpty ? (
							<View style={{ paddingRight: 8 }}>
								<StoredBar fraction={summary.storedFraction} />
							</View>
						) : null}
						{summary.savedText !== undefined || summary.updatedText !== undefined ? (
							<View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8 }}>
								{summary.savedText !== undefined ? (
									<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
										<Icon name="arrow.down" size={14} color={systemColors.green} />
										<Text style={[m3Type.labelMedium, { color: systemColors.green }]}>
											{summary.savedText}
										</Text>
									</View>
								) : null}
								<View style={{ flex: 1 }} />
								{summary.updatedText !== undefined ? (
									<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
										{summary.updatedText}
									</Text>
								) : null}
							</View>
						) : null}
					</View>
				)}
				{summary !== undefined && summary.stats.length > 0 ? (
					<>
						<Pressable
							onPress={() => setExpanded(!expanded)}
							accessibilityRole="button"
							accessibilityState={{ expanded }}
							android_ripple={{ color: colors.separator as string }}
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								minHeight: 48,
								paddingHorizontal: 16
							}}
						>
							<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>Breakdown</Text>
							<Icon
								name={expanded ? 'chevron.up' : 'chevron.down'}
								size={18}
								color={colors.secondaryLabel}
							/>
						</Pressable>
						{expanded
							? summary.stats.map((stat) => (
									<MaterialListItem
										key={stat.id}
										headline={stat.label}
										supporting={stat.detail === '' ? undefined : stat.detail}
										trailingText={stat.value}
									/>
								))
							: null}
					</>
				) : null}
				{summary?.failureText !== undefined ? (
					<View
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 8,
							paddingHorizontal: 16,
							paddingVertical: 12
						}}
					>
						<Icon name="exclamationmark.triangle.fill" size={16} color={systemColors.orange} />
						<Text style={[m3Type.bodySmall, { color: systemColors.orange, flex: 1 }]}>
							{summary.failureText}
						</Text>
					</View>
				) : null}
			</MaterialListGroup>
		</View>
	);
}
