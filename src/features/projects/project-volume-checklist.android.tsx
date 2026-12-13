import { Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { M3Switch } from '@/ui/material/switch';

import {
	projectVolumeSubtitle,
	type ProjectVolumeChecklistProps
} from './project-volume-checklist.types';

export function ProjectVolumeChecklist({
	volumes,
	isChecked,
	isSelectable,
	onChange,
	note,
	disabled
}: ProjectVolumeChecklistProps) {
	return (
		<>
			{volumes.map((volume) => {
				const selectable = isSelectable?.(volume) ?? true;
				const off = disabled === true || !selectable;
				const subtitle = projectVolumeSubtitle(volume, note);
				return (
					<View
						key={volume.key}
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 16,
							minHeight: 56,
							paddingHorizontal: 16,
							paddingVertical: 8,
							opacity: off ? 0.5 : 1
						}}
					>
						<View style={{ flex: 1, gap: 2 }}>
							<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{volume.key}</Text>
							{subtitle !== '' ? (
								<Text
									style={[
										m3Type.bodySmall,
										{ color: colors.secondaryLabel, fontFamily: monoFamily }
									]}
								>
									{subtitle}
								</Text>
							) : null}
						</View>
						<M3Switch
							value={isChecked(volume)}
							disabled={off}
							onValueChange={(checked) => onChange(volume, checked)}
							accessibilityLabel={volume.key}
						/>
					</View>
				);
			})}
		</>
	);
}
