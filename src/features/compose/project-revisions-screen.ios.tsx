import {
	Button,
	List,
	NavigationStack,
	Section,
	Text,
	Toolbar,
	ToolbarItem,
	VStack
} from '@expo/ui/swift-ui';
import {
	font,
	foregroundStyle,
	listRowBackground,
	listRowInsets,
	listRowSeparator,
	navigationTitle,
	navigationBarTitleDisplayMode,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import { colors, systemColors, withOpacity } from '@/theme/colors';
import { Host } from '@/ui/host';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { useProjectRevisions } from './use-project-revisions';

export function ProjectRevisionsScreen() {
	const model = useProjectRevisions();
	const symbol = useAppAccentToolbarSymbol();
	return (
		<Host style={{ flex: 1 }}>
			<NavigationStack>
				<Toolbar>
					<List
						modifiers={[
							...sheetGlassModifiers(),
							navigationTitle(model.title),
							navigationBarTitleDisplayMode('inline')
						]}
					>
						<Section>
							<Text modifiers={[font({ textStyle: 'subheadline' })]}>{model.message}</Text>
							{model.warning ? <Text>{model.warning}</Text> : null}
							{model.actions.map((action) => (
								<Button key={action.title} label={action.title} onPress={action.onPress} />
							))}
						</Section>
						<Section>
							<List.ForEach
								data={model.rows}
								keyExtractor={(item) => item.key}
								estimatedItemSize={48}
							>
								{({ item }) => {
									if (item.type === 'revision')
										return (
											<Button
												onPress={() => model.select(item.revision)}
												modifiers={[foregroundStyle(colors.label)]}
											>
												<VStack alignment="leading" spacing={4}>
													<Text>{item.title}</Text>
													<Text
														modifiers={[
															font({ textStyle: 'caption' }),
															foregroundStyle({ type: 'hierarchical', style: 'secondary' })
														]}
													>
														{item.subtitle}
													</Text>
												</VStack>
											</Button>
										);
									const { kind, text } = item.line;
									return (
										<Text
											modifiers={[
												font(
													kind === 'file'
														? { textStyle: 'headline' }
														: { textStyle: 'caption', design: 'monospaced' }
												),
												textSelection(true),
												listRowInsets({ leading: 12, trailing: 12, top: 2, bottom: 2 }),
												listRowSeparator('hidden'),
												...(kind === 'added' || kind === 'removed'
													? [
															listRowBackground(
																withOpacity(
																	kind === 'added' ? systemColors.green : systemColors.red,
																	0.16
																)
															)
														]
													: [])
											]}
										>
											{text}
										</Text>
									);
								}}
							</List.ForEach>
						</Section>
					</List>
					<Toolbar.Content>
						<ToolbarItem placement="topBarLeading">
							<Button label={model.backLabel} onPress={model.back} modifiers={symbol} />
						</ToolbarItem>
					</Toolbar.Content>
				</Toolbar>
			</NavigationStack>
		</Host>
	);
}
