import type { ReactNode } from 'react';

export type MarkdownFileViewProps = {
	text: string;
	isLoading: boolean;
	errorMessage?: string;
	children: (onEdited: () => void) => ReactNode;
};
