import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import {
	LabelGroupInfo,
	LabelResourceKindTitle,
	labelValueIsMonospaced,
	labelValueText,
	parseWellKnownLabels,
	type LabelEntry,
	type LabelField,
	type LabelResource,
	type LabelValue
} from '@/core/well-known-labels';
import { colors, systemColors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup } from '@/ui/material/list';
import { showToast, Toasts } from '@/ui/toast';

import { CachedAsyncImage } from './cached-async-image';
import { m3 } from './material-colors';
import { m3Type, monoFamily } from './type-scale';

const rowStyle = { paddingHorizontal: 16, paddingVertical: 10, gap: 3 };

function openLink(url: string) {
	void Linking.openURL(url).catch(() => showToast(Toasts.error("Couldn't open the link.")));
}

function Separator() {
	return <View style={{ height: 0.5, marginLeft: 16, backgroundColor: colors.separator }} />;
}

function GroupHeader({ title, icon }: { title: string; icon: string }) {
	return (
		<View
			accessible
			accessibilityRole="header"
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				paddingHorizontal: 16,
				paddingTop: 20,
				paddingBottom: 6
			}}
		>
			<Icon name={icon} size={18} color={colors.secondaryLabel} />
			<Text style={[m3Type.titleSmall, { color: colors.secondaryLabel, flexShrink: 1 }]}>
				{title}
			</Text>
		</View>
	);
}

function ValueView({ value }: { value: LabelValue }) {
	if (value.kind === 'boolean') {
		return (
			<Text
				style={[
					m3Type.bodyLarge,
					{ color: value.value ? systemColors.green : colors.secondaryLabel, fontWeight: '600' }
				]}
			>
				{labelValueText(value)}
			</Text>
		);
	}
	if (value.kind === 'url') {
		return (
			<Pressable
				onPress={() => openLink(value.href)}
				accessibilityRole="link"
				style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
			>
				<Text style={[m3Type.bodyLarge, { color: m3.primary, flexShrink: 1 }]}>
					{value.display}
				</Text>
				<Icon name="arrow.up.right.square" size={14} color={m3.primary} />
			</Pressable>
		);
	}
	if (value.kind === 'icon' && value.previewUrl) {
		return (
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<CachedAsyncImage
					url={value.previewUrl}
					size={22}
					fallback={<Icon name="photo" size={18} color={colors.secondaryLabel} />}
				/>
				<Text
					selectable
					style={[m3Type.bodyLarge, { color: colors.label, fontFamily: monoFamily, flexShrink: 1 }]}
				>
					{value.rawValue}
				</Text>
			</View>
		);
	}
	if (value.kind === 'datetime') {
		return (
			<View style={{ gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{labelValueText(value)}</Text>
				<Text
					selectable
					style={[m3Type.bodySmall, { color: colors.secondaryLabel, fontFamily: monoFamily }]}
				>
					{value.iso}
				</Text>
			</View>
		);
	}
	return (
		<Text
			selectable
			style={[
				m3Type.bodyLarge,
				{
					color: colors.label,
					fontFamily: labelValueIsMonospaced(value) ? monoFamily : undefined
				}
			]}
		>
			{labelValueText(value)}
		</Text>
	);
}

function FieldRow({ field }: { field: LabelField }) {
	return (
		<View style={rowStyle}>
			<Text style={[m3Type.labelMedium, { color: colors.secondaryLabel }]}>{field.label}</Text>
			<ValueView value={field.value} />
		</View>
	);
}

function RawRow({ entry }: { entry: LabelEntry }) {
	return (
		<View style={rowStyle}>
			<Text
				selectable
				style={[m3Type.labelMedium, { color: colors.secondaryLabel, fontFamily: monoFamily }]}
			>
				{entry.key}
			</Text>
			<Text selectable style={[m3Type.bodyLarge, { color: colors.label, fontFamily: monoFamily }]}>
				{entry.value}
			</Text>
		</View>
	);
}

function FieldRows({ fields }: { fields: LabelField[] }) {
	return (
		<>
			{fields.map((field, index) => (
				<View key={`${field.rawKey}:${field.label}`}>
					{index > 0 ? <Separator /> : null}
					<FieldRow field={field} />
				</View>
			))}
		</>
	);
}

function ResourceGroup({ resource, icon }: { resource: LabelResource; icon: string }) {
	const kind = LabelResourceKindTitle[resource.kind];
	const header = [resource.name, kind].filter(Boolean).join(' · ');
	const hasContent =
		resource.meta.length > 0 || resource.codeBlock !== undefined || resource.fields.length > 0;
	return (
		<View>
			<GroupHeader title={header} icon={icon} />
			{hasContent ? (
				<MaterialListGroup>
					{resource.meta.length > 0 ? (
						<Text
							style={[
								m3Type.bodySmall,
								{ color: colors.secondaryLabel, fontFamily: monoFamily, padding: 16 }
							]}
						>
							{resource.meta.join(' · ')}
						</Text>
					) : null}
					{resource.codeBlock ? (
						<>
							{resource.meta.length > 0 ? <Separator /> : null}
							<View style={[rowStyle, { gap: 6 }]}>
								<Text style={[m3Type.labelMedium, { color: colors.secondaryLabel }]}>
									{resource.codeBlock.kind === 'rule' ? 'Rule' : 'Command'}
								</Text>
								<Text
									selectable
									style={[m3Type.bodyLarge, { color: colors.label, fontFamily: monoFamily }]}
								>
									{resource.codeBlock.value}
								</Text>
								{resource.codeBlock.links.map((link) => {
									const href = link.href;
									return href ? (
										<Pressable
											key={link.label}
											onPress={() => openLink(href)}
											accessibilityRole="link"
										>
											<Text
												style={[m3Type.bodySmall, { color: m3.primary, fontFamily: monoFamily }]}
											>
												{link.label}
											</Text>
										</Pressable>
									) : (
										<Text
											key={link.label}
											style={[
												m3Type.bodySmall,
												{ color: colors.secondaryLabel, fontFamily: monoFamily }
											]}
										>
											{link.label}
										</Text>
									);
								})}
							</View>
						</>
					) : null}
					{resource.fields.length > 0 ? (
						<>
							{resource.meta.length > 0 || resource.codeBlock ? <Separator /> : null}
							<FieldRows fields={resource.fields} />
						</>
					) : null}
				</MaterialListGroup>
			) : null}
		</View>
	);
}

export function WellKnownLabelsList({ labels }: { labels: Record<string, string> | undefined }) {
	const parsed = parseWellKnownLabels(labels);
	return (
		<ScrollView
			style={{ backgroundColor: colors.systemGroupedBackground }}
			contentContainerStyle={{ paddingBottom: 24 }}
		>
			{parsed.groups.map((group) => {
				const info = LabelGroupInfo[group.id];
				return (
					<View key={group.id}>
						{group.fields.length > 0 ? (
							<>
								<GroupHeader title={info.title} icon={info.systemImage} />
								<MaterialListGroup>
									<FieldRows fields={group.fields} />
								</MaterialListGroup>
							</>
						) : null}
						{group.resources.map((resource) => (
							<ResourceGroup key={resource.id} resource={resource} icon={info.systemImage} />
						))}
					</View>
				);
			})}
			{parsed.other.length > 0 ? (
				<>
					<GroupHeader title={parsed.groups.length > 0 ? 'Other Labels' : 'Labels'} icon="tag" />
					<MaterialListGroup>
						{parsed.other.map((entry, index) => (
							<View key={entry.key}>
								{index > 0 ? <Separator /> : null}
								<RawRow entry={entry} />
							</View>
						))}
					</MaterialListGroup>
				</>
			) : null}
		</ScrollView>
	);
}
