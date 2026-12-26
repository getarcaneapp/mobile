import { Host } from '@/ui/host';
import {
	Checkbox,
	DropdownMenu,
	DropdownMenuItem,
	Text as ComposeText
} from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
	useEnvironmentFilter,
	useEnvironmentsStore,
	useFilterableEnvironments
} from '@/stores/environments-store';
import { colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup, MaterialListItem, MaterialSectionHeader } from '@/ui/material/list';

import {
	environmentActionIsMenu,
	environmentTitle,
	type EnvironmentActionButtonProps,
	type EnvironmentLabelProps,
	type EnvironmentLoadFailuresSectionProps
} from './environment-label.types';
import { m3 } from './material-colors';
import { m3Type } from './type-scale';

export function EnvironmentLabel({ name, color }: EnvironmentLabelProps) {
	if (!name) return null;
	const tint = color ?? colors.secondaryLabel;
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
			<Icon name="server.rack" size={12} color={tint} />
			<Text style={[m3Type.bodySmall, { color: tint }]}>{name}</Text>
		</View>
	);
}

function CheckboxRow({
	title,
	selected,
	onPress
}: {
	title: string;
	selected: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: selected }}
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				minHeight: 56,
				paddingHorizontal: 16,
				gap: 16
			}}
		>
			<Host matchContents>
				<Checkbox value={selected} onCheckedChange={onPress} />
			</Host>
			<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>{title}</Text>
		</Pressable>
	);
}

export function EnvironmentFilterSection() {
	const environments = useFilterableEnvironments();
	const filter = useEnvironmentFilter();
	if (environments.length === 0) return null;
	return (
		<View>
			<MaterialSectionHeader title="Agents" />
			<MaterialListGroup>
				<CheckboxRow
					title="All Agents"
					selected={!environments.some((e) => filter.includes(e.id))}
					onPress={() => useEnvironmentsStore.getState().setEnvironmentFilter([])}
				/>
				{environments.map((environment) => (
					<CheckboxRow
						key={environment.id}
						title={environmentTitle(environment)}
						selected={filter.includes(environment.id)}
						onPress={() => useEnvironmentsStore.getState().toggleEnvironmentFilter(environment.id)}
					/>
				))}
			</MaterialListGroup>
		</View>
	);
}

export function EnvironmentLoadFailuresSection({
	failures,
	retry
}: EnvironmentLoadFailuresSectionProps) {
	if (failures.length === 0) return null;
	return (
		<MaterialListGroup>
			{failures.map((failure) => (
				<MaterialListItem
					key={failure.id}
					icon="exclamationmark.triangle"
					headline={`Couldn't load ${environmentTitle(failure.environment)}`}
					supporting={failure.message}
				/>
			))}
			<MaterialListItem
				headline="Retry"
				icon="arrow.clockwise"
				iconColor={m3.primary}
				onPress={retry}
			/>
		</MaterialListGroup>
	);
}

export function EnvironmentActionButton({
	title,
	systemImage,
	environments,
	action
}: EnvironmentActionButtonProps) {
	const [expanded, setExpanded] = useState(false);
	const first = environments[0];
	if (!environmentActionIsMenu(environments)) {
		if (!first) return null;
		return (
			<MaterialListItem headline={title} icon={systemImage} onPress={() => action(first.id)} />
		);
	}
	return (
		<View>
			<MaterialListItem
				headline={title}
				icon={systemImage}
				trailing={<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />}
				onPress={() => setExpanded(true)}
			/>
			<Host matchContents style={{ position: 'absolute', right: 16, bottom: 0 }}>
				<DropdownMenu expanded={expanded} onDismissRequest={() => setExpanded(false)}>
					<DropdownMenu.Items>
						{environments.map((environment) => (
							<DropdownMenuItem
								key={environment.id}
								onClick={() => {
									setExpanded(false);
									action(environment.id);
								}}
							>
								<DropdownMenuItem.Text>
									<ComposeText>{environmentTitle(environment)}</ComposeText>
								</DropdownMenuItem.Text>
							</DropdownMenuItem>
						))}
					</DropdownMenu.Items>
				</DropdownMenu>
			</Host>
		</View>
	);
}
