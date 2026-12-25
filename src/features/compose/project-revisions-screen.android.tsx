import { Stack, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import { AndroidToolbar } from '@/features/containers/android-toolbar';
import { colors, systemColors, withOpacity } from '@/theme/colors';
import { GroupedFlashList } from '@/ui/components/grouped-flash-list';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { ripple, TextAction } from './compose-android-kit';
import { useProjectRevisions } from './use-project-revisions';

export function ProjectRevisionsScreen() {
	const model = useProjectRevisions();
	const { back } = model;
	useFocusEffect(
		useCallback(() => {
			const sub = BackHandler.addEventListener('hardwareBackPress', () => {
				back();
				return true;
			});
			return () => sub.remove();
		}, [back])
	);
	return (
		<>
			<Stack.Screen options={{ title: model.title, headerBackVisible: false }} />
			<AndroidToolbar
				placement="left"
				items={[
					{
						kind: 'button',
						id: 'back',
						label: model.backLabel,
						icon: model.backLabel === 'Done' ? 'xmark' : 'chevron.left',
						onPress: model.back
					}
				]}
			/>
			<GroupedFlashList
				data={model.rows}
				header={
					<View style={{ padding: 16, gap: 8 }}>
						<Text style={[m3Type.bodyMedium, { color: colors.label }]}>{model.message}</Text>
						{model.warning ? (
							<Text style={[m3Type.bodyMedium, { color: colors.label }]}>{model.warning}</Text>
						) : null}
						{model.actions.map((action) => (
							<TextAction key={action.title} title={action.title} onPress={action.onPress} />
						))}
					</View>
				}
				renderEntry={(item) => {
					if (item.type === 'revision')
						return (
							<Pressable
								accessibilityRole="button"
								onPress={() => model.select(item.revision)}
								android_ripple={ripple}
								style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}
							>
								<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{item.title}</Text>
								<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
									{item.subtitle}
								</Text>
							</Pressable>
						);
					const { kind, text } = item.line;
					const tint =
						kind === 'added'
							? systemColors.green
							: kind === 'removed'
								? systemColors.red
								: undefined;
					return (
						<Text
							selectable
							style={[
								kind === 'file'
									? m3Type.titleMedium
									: [m3Type.bodySmall, { fontFamily: monoFamily }],
								{
									paddingHorizontal: 16,
									paddingVertical: kind === 'file' ? 12 : 2,
									color: colors.label,
									backgroundColor: tint ? withOpacity(tint, 0.16) : undefined
								}
							]}
						>
							{text}
						</Text>
					);
				}}
			/>
		</>
	);
}
