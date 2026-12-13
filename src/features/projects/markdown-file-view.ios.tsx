import { Picker, Text, VStack } from '@expo/ui/swift-ui';
import { frame, labelsHidden, padding, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { MarkdownView } from '@/ui/components/markdown-view';

import { markdownFileViewOptions, useMarkdownFileMode } from './markdown-file-mode';
import type { MarkdownFileViewProps } from './markdown-file-view.types';

export function MarkdownFileView({
	text,
	isLoading,
	errorMessage,
	children
}: MarkdownFileViewProps) {
	const mode = useMarkdownFileMode({ text, isLoading, errorMessage });
	return (
		<VStack spacing={0}>
			<Picker
				label="Markdown View"
				selection={mode.view}
				onSelectionChange={(value: string) => mode.setView(value === 'raw' ? 'raw' : 'preview')}
				modifiers={[
					pickerStyle('segmented'),
					labelsHidden(),
					padding({ horizontal: 16, vertical: 8 })
				]}
			>
				{markdownFileViewOptions.map((option) => (
					<Text key={option.value} modifiers={[tag(option.value)]}>
						{option.title}
					</Text>
				))}
			</Picker>
			{mode.view === 'raw' ? (
				children(mode.markEdited)
			) : isLoading ? (
				<VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
					<ArcaneLoadingViewSwiftUI label="Loading file..." />
				</VStack>
			) : (
				<MarkdownView text={text} />
			)}
		</VStack>
	);
}
