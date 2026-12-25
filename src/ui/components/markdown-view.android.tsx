import { FlashList } from '@shopify/flash-list';
import { Linking, ScrollView, Text, View, type TextStyle } from 'react-native';

import { urlScheme } from '@/core/networking/url-scheme';
import { colors, systemColors, withOpacity } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import {
	parseInlineMarkdown,
	parseMarkdown,
	type MarkdownBlock,
	type MarkdownInlineRun
} from './markdown-document';
import { markdownListMarker, markdownRows, type MarkdownViewProps } from './markdown-view.types';

const headingStyles: TextStyle[] = [
	{ fontSize: 26, lineHeight: 34, fontWeight: '700' },
	{ fontSize: 22, lineHeight: 28, fontWeight: '700' },
	{ fontSize: 19, lineHeight: 26, fontWeight: '700' },
	{ fontSize: 17, lineHeight: 24, fontWeight: '700' },
	{ fontSize: 15, lineHeight: 22, fontWeight: '700' },
	{ fontSize: 14, lineHeight: 20, fontWeight: '700' }
];

const codeBackground = withOpacity(systemColors.gray, 0.16);

function runStyle(run: MarkdownInlineRun): TextStyle {
	return {
		fontWeight: run.bold ? '700' : undefined,
		fontStyle: run.italic ? 'italic' : undefined,
		textDecorationLine: run.strike ? 'line-through' : run.link ? 'underline' : undefined,
		fontFamily: run.code ? monoFamily : undefined,
		backgroundColor: run.code ? codeBackground : undefined,
		color: run.link ? m3.primary : undefined
	};
}

function openLink(url: string) {
	const scheme = urlScheme(url);
	if (scheme === 'http' || scheme === 'https' || scheme === 'mailto')
		void Linking.openURL(url).catch(() => {});
}

function InlineText({ text, style }: { text: string; style?: TextStyle | TextStyle[] }) {
	const runs = parseInlineMarkdown(text);
	return (
		<Text selectable style={[m3Type.bodyLarge, { color: colors.label }, style]}>
			{runs.map((run, index) => (
				<Text
					key={`${index}`}
					style={runStyle(run)}
					onPress={run.link ? () => openLink(run.link ?? '') : undefined}
					accessibilityRole={run.link ? 'link' : undefined}
				>
					{run.text}
				</Text>
			))}
		</Text>
	);
}

function BlockView({ block }: { block: MarkdownBlock }) {
	switch (block.kind) {
		case 'heading':
			return (
				<View
					style={{
						paddingTop: block.level <= 2 ? 8 : 4,
						paddingBottom: block.level <= 2 ? 6 : 0,
						borderBottomWidth: block.level <= 2 ? 1 : 0,
						borderBottomColor: colors.separator
					}}
				>
					<InlineText
						text={block.text}
						style={headingStyles[Math.min(block.level, 6) - 1] ?? headingStyles[5]}
					/>
				</View>
			);
		case 'paragraph':
			return <InlineText text={block.text} />;
		case 'list':
			return (
				<View style={{ gap: 6 }}>
					{block.items.map((item, index) => (
						<View
							key={`${index}`}
							style={{ flexDirection: 'row', gap: 8, paddingLeft: item.depth * 18 }}
						>
							{item.checked !== undefined ? (
								<View style={{ height: 24, justifyContent: 'center' }}>
									<Icon
										name={item.checked ? 'checkmark.square.fill' : 'square'}
										size={18}
										color={item.checked ? m3.primary : colors.secondaryLabel}
									/>
								</View>
							) : (
								<Text style={[m3Type.bodyLarge, { color: colors.secondaryLabel, minWidth: 14 }]}>
									{markdownListMarker(block.ordered, item.marker, item.depth)}
								</Text>
							)}
							<View style={{ flex: 1 }}>
								<InlineText text={item.text} />
							</View>
						</View>
					))}
				</View>
			);
		case 'code':
			return (
				<ScrollView
					horizontal
					style={{ backgroundColor: codeBackground, borderRadius: 8 }}
					contentContainerStyle={{ padding: 12 }}
				>
					<Text
						selectable
						style={[m3Type.bodyMedium, { color: colors.label, fontFamily: monoFamily }]}
					>
						{block.text}
					</Text>
				</ScrollView>
			);
		case 'quote':
			return (
				<View
					style={{
						borderLeftWidth: 3,
						borderLeftColor: colors.separator,
						paddingLeft: 12,
						gap: 8,
						opacity: 0.8
					}}
				>
					{block.blocks.map((child, index) => (
						<BlockView key={`${index}`} block={child} />
					))}
				</View>
			);
		case 'rule':
			return <View style={{ height: 1, backgroundColor: colors.separator, marginVertical: 4 }} />;
		case 'table':
			return (
				<ScrollView horizontal>
					<View style={{ borderWidth: 1, borderColor: colors.separator, borderRadius: 8 }}>
						{[block.header, ...block.rows].map((row, rowIndex) => (
							<View
								key={`${rowIndex}`}
								style={{
									flexDirection: 'row',
									borderTopWidth: rowIndex === 0 ? 0 : 1,
									borderTopColor: colors.separator
								}}
							>
								{block.header.map((_, index) => (
									<View
										key={`${index}`}
										style={{ width: 160, paddingHorizontal: 10, paddingVertical: 8 }}
									>
										<InlineText
											text={row[index] ?? ''}
											style={[
												m3Type.bodyMedium,
												{
													fontWeight: rowIndex === 0 ? '600' : undefined,
													textAlign:
														block.alignments[index] === 'center'
															? 'center'
															: block.alignments[index] === 'trailing'
																? 'right'
																: 'left'
												}
											]}
										/>
									</View>
								))}
							</View>
						))}
					</View>
				</ScrollView>
			);
	}
}

export function MarkdownView({ text }: MarkdownViewProps) {
	const rows = markdownRows(parseMarkdown(text));
	if (rows.length === 0) {
		return (
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.secondaryLabel }]}>Nothing to preview</Text>
			</View>
		);
	}
	return (
		<FlashList
			data={rows}
			keyExtractor={(row) => row.id}
			getItemType={(row) => row.block.kind}
			renderItem={({ item }) => (
				<View style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
					<BlockView block={item.block} />
				</View>
			)}
			style={{ backgroundColor: colors.systemBackground }}
			contentContainerStyle={{ paddingVertical: 10 }}
		/>
	);
}
