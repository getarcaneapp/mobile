import { Menu, Section, Toggle } from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityLabel,
	font,
	foregroundStyle,
	menuActionDismissBehavior
} from '@expo/ui/swift-ui/modifiers';

import { colors } from '@/theme/colors';
import type { AgentFieldsMenuProps } from './agent-fields-menu.types';

export function AgentFieldsMenu({ model }: AgentFieldsMenuProps) {
	return (
		<Menu
			label={
				<Image
					systemName="slider.horizontal.3"
					modifiers={[
						font({ textStyle: 'body', weight: 'semibold' }),
						foregroundStyle(colors.secondaryLabel)
					]}
				/>
			}
			modifiers={[accessibilityLabel('Agent fields')]}
		>
			<Section title="Show Fields">
				{model.fields.map((field) => (
					<Toggle
						key={field.id}
						label={field.title}
						isOn={field.visible}
						onIsOnChange={() => model.toggle(field.id)}
						modifiers={[menuActionDismissBehavior('disabled')]}
					/>
				))}
			</Section>
		</Menu>
	);
}
