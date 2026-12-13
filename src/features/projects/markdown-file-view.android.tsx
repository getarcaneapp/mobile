import { View } from 'react-native';

import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { MarkdownView } from '@/ui/components/markdown-view';

import { MaterialSegmentedButtons } from '@/features/images/security/material-segmented';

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
		<View style={{ flex: 1, backgroundColor: colors.systemBackground }}>
			<View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
				<MaterialSegmentedButtons
					options={markdownFileViewOptions}
					selection={mode.view}
					onSelect={mode.setView}
				/>
			</View>
			{mode.view === 'raw' ? (
				children(mode.markEdited)
			) : isLoading ? (
				<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
					<ArcaneLoadingView label="Loading file..." />
				</View>
			) : (
				<View style={{ flex: 1 }}>
					<MarkdownView text={text} />
				</View>
			)}
		</View>
	);
}
