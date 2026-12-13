import { Text, Toggle } from '@expo/ui/swift-ui';
import { disabled as disabledModifier } from '@expo/ui/swift-ui/modifiers';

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
				const subtitle = projectVolumeSubtitle(volume, note);
				return (
					<Toggle
						key={volume.key}
						isOn={isChecked(volume)}
						onIsOnChange={(checked) => onChange(volume, checked)}
						modifiers={[disabledModifier(disabled === true || !selectable)]}
					>
						<Text>{volume.key}</Text>
						{subtitle !== '' ? <Text>{subtitle}</Text> : null}
					</Toggle>
				);
			})}
		</>
	);
}
