import {
	Button,
	DisclosureGroup,
	Form,
	Label,
	NavigationStack,
	ScrollView,
	Section,
	Text,
	Toolbar,
	ToolbarItem,
	VStack
} from '@expo/ui/swift-ui';
import {
	background,
	font,
	foregroundStyle,
	frame,
	navigationTitle,
	padding,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';

import { systemColors, withOpacity } from '@/theme/colors';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Host } from '@/ui/host';

import { useProjectDraftReview } from './use-project-draft-review';
import { AdvancedGate } from '@/features/navigation/advanced-gate';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

const maxStyledDiffLines = 200;

function ProjectDraftReviewScreenContent() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useProjectDraftReview();
	const [diffExpanded, setDiffExpanded] = useState(true);
	const useStyledLines = model.diffLines.length > 0 && model.diffLines.length <= maxStyledDiffLines;

	return (
		<Host style={{ flex: 1 }}>
			<NavigationStack>
				<Toolbar>
					<Form modifiers={[...sheetGlassModifiers(), navigationTitle('Review Changes')]}>
						<Section title="Changes">
							{model.composeChanged ? (
								<Label title="Compose configuration changed" systemImage="doc.text" />
							) : null}
							{model.serviceChanges.map((change) => (
								<Text key={change} modifiers={[font({ textStyle: 'subheadline' })]}>
									{change}
								</Text>
							))}
							{model.environmentChanged ? (
								<Label title="Environment variables changed" systemImage="key" />
							) : null}
							{model.additionalChanges.map((change) => (
								<Text key={`additional-${change}`}>{change}</Text>
							))}
						</Section>
						{model.composeChanged ? (
							<Section>
								<DisclosureGroup
									label="YAML Diff"
									isExpanded={diffExpanded}
									onIsExpandedChange={setDiffExpanded}
								>
									<Text
										modifiers={[
											font({ textStyle: 'caption' }),
											foregroundStyle({ type: 'hierarchical', style: 'secondary' })
										]}
									>
										This diff may contain sensitive values.
									</Text>
									<ScrollView axes="horizontal">
										{useStyledLines ? (
											<VStack alignment="leading" spacing={2}>
												{model.diffLines.map((line, index) => (
													<Text
														key={index}
														modifiers={[
															font({ textStyle: 'caption', design: 'monospaced' }),
															textSelection(true),
															frame({ maxWidth: Infinity, alignment: 'leading' }),
															...(line.kind === 'added' || line.kind === 'removed'
																? [
																		padding({ horizontal: 4, vertical: 1 }),
																		background(
																			withOpacity(
																				line.kind === 'added'
																					? systemColors.green
																					: systemColors.red,
																				0.16
																			)
																		)
																	]
																: [])
														]}
													>
														{line.text}
													</Text>
												))}
											</VStack>
										) : (
											<Text
												modifiers={[
													font({ textStyle: 'caption', design: 'monospaced' }),
													textSelection(true)
												]}
											>
												{model.sourceDiff}
											</Text>
										)}
									</ScrollView>
								</DisclosureGroup>
							</Section>
						) : null}
						<Section
							footer={<Text>Saving stores your files. Deployment is a separate operation.</Text>}
						>
							<Button label={model.saveTitle} onPress={() => model.save(false)} />
							{model.canDeploy ? (
								<Button label="Save and deploy" onPress={() => model.save(true)} />
							) : null}
						</Section>
					</Form>
					<Toolbar.Content>
						<ToolbarItem placement="cancellationAction">
							<Button label="Cancel" onPress={model.cancel} modifiers={toolbarSymbol} />
						</ToolbarItem>
					</Toolbar.Content>
				</Toolbar>
			</NavigationStack>
		</Host>
	);
}

export function ProjectDraftReviewScreen() {
	return (
		<AdvancedGate>
			<ProjectDraftReviewScreenContent />
		</AdvancedGate>
	);
}
