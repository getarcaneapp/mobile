import {
	ContentUnavailableView,
	Divider,
	Grid,
	HStack,
	LazyVStack,
	Rectangle,
	ScrollView,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	background,
	clipShape,
	font,
	foregroundStyle,
	frame,
	gridColumnAlignment,
	padding,
	textSelection,
	type ModifierConfig
} from '@expo/ui/swift-ui/modifiers';

import { systemColors, withOpacity } from '@/theme/colors';
import { Image } from '@/ui/components/swiftui-image';

import { inlineMarkdownSource, parseMarkdown, type MarkdownBlock } from './markdown-document';
import { markdownListMarker, markdownRows, type MarkdownViewProps } from './markdown-view.types';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const leadingFill = frame({ maxWidth: Infinity, alignment: 'leading' });

type HeadingStyle = 'title' | 'title2' | 'title3' | 'headline' | 'subheadline';

function headingStyle(level: number): HeadingStyle {
	switch (level) {
		case 1:
			return 'title';
		case 2:
			return 'title2';
		case 3:
			return 'title3';
		case 4:
			return 'headline';
		default:
			return 'subheadline';
	}
}

function InlineText({ text, modifiers = [] }: { text: string; modifiers?: ModifierConfig[] }) {
	return (
		<Text markdownEnabled modifiers={[...modifiers, textSelection(true), leadingFill]}>
			{inlineMarkdownSource(text)}
		</Text>
	);
}

function BlockView({ block }: { block: MarkdownBlock }) {
	switch (block.kind) {
		case 'heading':
			return (
				<VStack
					alignment="leading"
					spacing={6}
					modifiers={[padding({ top: block.level <= 2 ? 8 : 4 })]}
				>
					<InlineText
						text={block.text}
						modifiers={[font({ textStyle: headingStyle(block.level), weight: 'bold' })]}
					/>
					{block.level <= 2 ? <Divider /> : null}
				</VStack>
			);
		case 'paragraph':
			return <InlineText text={block.text} />;
		case 'list':
			return (
				<VStack alignment="leading" spacing={6}>
					{block.items.map((item, index) => (
						<HStack
							key={`${index}`}
							alignment="firstTextBaseline"
							spacing={8}
							modifiers={[padding({ leading: item.depth * 18 })]}
						>
							{item.checked !== undefined ? (
								<Image
									systemName={item.checked ? 'checkmark.square.fill' : 'square'}
									modifiers={[foregroundStyle(item.checked ? systemColors.green : secondary)]}
								/>
							) : (
								<Text modifiers={[foregroundStyle(secondary)]}>
									{markdownListMarker(block.ordered, item.marker, item.depth)}
								</Text>
							)}
							<InlineText text={item.text} />
						</HStack>
					))}
				</VStack>
			);
		case 'code':
			return (
				<ScrollView
					axes="horizontal"
					modifiers={[
						leadingFill,
						background(withOpacity(systemColors.gray, 0.12)),
						clipShape('roundedRectangle', 8)
					]}
				>
					<Text
						modifiers={[
							font({ textStyle: 'footnote', design: 'monospaced' }),
							textSelection(true),
							padding({ all: 12 })
						]}
					>
						{block.text === '' ? ' ' : block.text}
					</Text>
				</ScrollView>
			);
		case 'quote':
			return (
				<HStack alignment="top" spacing={10}>
					<Rectangle
						modifiers={[frame({ width: 3 }), foregroundStyle(withOpacity(systemColors.gray, 0.5))]}
					/>
					<VStack alignment="leading" spacing={8} modifiers={[foregroundStyle(secondary)]}>
						{block.blocks.map((child, index) => (
							<BlockView key={`${index}`} block={child} />
						))}
					</VStack>
				</HStack>
			);
		case 'rule':
			return <Divider modifiers={[padding({ vertical: 4 })]} />;
		case 'table':
			return (
				<ScrollView axes="horizontal" modifiers={[leadingFill]}>
					<Grid alignment="leading" horizontalSpacing={16} verticalSpacing={8}>
						<Grid.Row>
							{block.header.map((cell, index) => (
								<Text
									key={`${index}`}
									markdownEnabled
									modifiers={[
										font({ textStyle: 'subheadline', weight: 'semibold' }),
										gridColumnAlignment(block.alignments[index] ?? 'leading')
									]}
								>
									{inlineMarkdownSource(cell)}
								</Text>
							))}
						</Grid.Row>
						<Divider />
						{block.rows.map((row, rowIndex) => (
							<Grid.Row key={`${rowIndex}`}>
								{block.header.map((_, index) => (
									<Text
										key={`${index}`}
										markdownEnabled
										modifiers={[font({ textStyle: 'subheadline' }), textSelection(true)]}
									>
										{inlineMarkdownSource(row[index] ?? '')}
									</Text>
								))}
							</Grid.Row>
						))}
					</Grid>
				</ScrollView>
			);
	}
}

export function MarkdownView({ text }: MarkdownViewProps) {
	const rows = markdownRows(parseMarkdown(text));
	if (rows.length === 0)
		return <ContentUnavailableView title="Nothing to Preview" systemImage="doc.text" />;
	return (
		<ScrollView modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
			<LazyVStack alignment="leading" spacing={12} modifiers={[padding({ all: 16 })]}>
				<LazyVStack.ForEach data={rows} keyExtractor={(row) => row.id} estimatedItemSize={44}>
					{({ item }) => <BlockView block={item.block} />}
				</LazyVStack.ForEach>
			</LazyVStack>
		</ScrollView>
	);
}
