import type { ReactNode } from 'react';
import type { SFSymbol } from 'sf-symbols-typescript';

export type GlanceCardProps = {
	children: ReactNode;
	onPress?: () => void;
	label?: string;
};

export type GlanceCardHeaderProps = {
	title: string;
	systemImage: SFSymbol;
	tint: string;
	accessory?: ReactNode;
};

export type GlanceValue = { amount: string; unit?: string };

export type BigValueProps = {
	value: GlanceValue;
	size?: 'tile' | 'card' | 'page';
	caption?: string;
};

export function valueSuffix({ value, caption }: BigValueProps): string {
	return [value.unit, caption].filter((part) => !!part).join(' ');
}
