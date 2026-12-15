import { MenuView } from '@react-native-menu/menu';
import { View } from 'react-native';

import { colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';

import type { AgentFieldsMenuProps } from './agent-fields-menu.types';

export function AgentFieldsMenu({ model }: AgentFieldsMenuProps) {
	return (
		<MenuView
			title="Show Fields"
			actions={model.fields.map((field) => ({
				id: field.id,
				title: field.title,
				state: field.visible ? 'on' : 'off'
			}))}
			onPressAction={({ nativeEvent }) => {
				const field = model.fields.find((item) => item.id === nativeEvent.event);
				if (field) model.toggle(field.id);
			}}
		>
			<View
				accessible
				accessibilityRole="button"
				accessibilityLabel="Agent fields"
				style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
			>
				<Icon name="slider.horizontal.3" size={22} color={colors.secondaryLabel} />
			</View>
		</MenuView>
	);
}
