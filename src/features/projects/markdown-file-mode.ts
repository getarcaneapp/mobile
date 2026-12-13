import { useState } from 'react';

export type MarkdownFileView = 'preview' | 'raw';

export const markdownFileViewOptions: { value: MarkdownFileView; title: string }[] = [
	{ value: 'preview', title: 'Preview' },
	{ value: 'raw', title: 'Raw' }
];

export function defaultMarkdownFileView(args: {
	text: string;
	isLoading: boolean;
	errorMessage?: string;
}): MarkdownFileView {
	if (args.errorMessage !== undefined) return 'raw';
	return args.isLoading || args.text !== '' ? 'preview' : 'raw';
}

export function useMarkdownFileMode(args: {
	text: string;
	isLoading: boolean;
	errorMessage?: string;
}) {
	const [choice, setChoice] = useState<MarkdownFileView>();
	const view = choice ?? defaultMarkdownFileView(args);
	return {
		view,
		setView: (next: MarkdownFileView) => setChoice(next),
		markEdited: () => {
			if (choice === undefined) setChoice('raw');
		}
	};
}
