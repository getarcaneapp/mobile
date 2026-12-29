import type { ReactElement } from 'react';
import type { ColorValue } from 'react-native';

import { systemColors } from '@/theme/colors';

export type InstallStreamLine = { id: string; text: string; isError?: boolean };

export type InstallStreamStatus =
	| { kind: 'running' }
	| { kind: 'success' }
	| { kind: 'failure'; message: string };

export const isTerminal = (status: InstallStreamStatus) => status.kind !== 'running';

export type DeploymentOperation = {
	id: string;
	title: string;
	systemImage: string;
	status: InstallStreamStatus;
	progressFraction?: number;
	currentPhase?: string;
	lines: InstallStreamLine[];
	isServerSynced?: boolean;
	presentation?: 'stream' | 'status';
	statusDetail?: string;
};

export function phaseLabel(operation: DeploymentOperation) {
	switch (operation.status.kind) {
		case 'running':
			return operation.currentPhase ?? 'running';
		case 'success':
			return 'complete';
		case 'failure':
			return 'failed';
	}
}

export function phaseTint(status: InstallStreamStatus): string | undefined {
	return status.kind === 'success'
		? systemColors.green
		: status.kind === 'failure'
			? systemColors.red
			: undefined;
}

export function doneLabel(status: InstallStreamStatus) {
	return status.kind === 'running' ? 'Running…' : status.kind === 'success' ? 'Done' : 'Close';
}

export function servicePrefixEnd(text: string): number | undefined {
	if (!text.startsWith('[')) return undefined;
	const close = text.indexOf(']');
	if (close <= 0) return undefined;
	const distance = close + 1;
	return distance <= 64 ? distance : undefined;
}

export const consolePalette = {
	background: '#0D0D11',
	text: '#FFFFFFDE',
	dim: '#FFFFFF6B',
	rule: '#FFFFFF1A',
	buttonFill: '#FFFFFF14'
} as const;

export type InstallStreamSheetProps = {
	operation: DeploymentOperation;
	onCancel: () => void;
	onDone: () => void;
	onHide: () => void;
	onRetry?: () => void;
};

export type StreamLogProps = {
	lines: readonly InstallStreamLine[];
	isRunning: boolean;
	showsCursor?: boolean;
	header?: ReactElement | null;
};

export type StreamActionsProps = Pick<
	InstallStreamSheetProps,
	'onCancel' | 'onDone' | 'onHide' | 'onRetry'
> & {
	status: InstallStreamStatus;
	copyableLines?: readonly InstallStreamLine[];
	tint: string;
	colors: { label: ColorValue; fill: ColorValue; caption: ColorValue };
};
