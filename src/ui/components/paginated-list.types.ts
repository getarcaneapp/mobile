import { createContext, type ReactNode } from 'react';

export const ListUX = {
	searchDebounce: 200,
	pageSizeDefault: 50
} as const;

export const LoadsOnEndReachedContext = createContext(false);

export type PaginatedListFooterProps = {
	hasMore: boolean;
	loadMoreError?: string;
	onRetry: () => void;
	onLoadMore: () => void;
};

export const placeholderWidths = [124, 92, 148, 108, 136, 84];

export type ResourceListContainerProps = {
	isLoading: boolean;
	label: string;
	compact?: boolean;
	children: ReactNode;
};

export function isValidURL(urlString: string): boolean {
	try {
		return Boolean(new URL(urlString).protocol);
	} catch {
		return false;
	}
}
