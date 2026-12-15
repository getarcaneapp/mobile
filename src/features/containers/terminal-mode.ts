import type { APIGeneration } from '@/sdk/client/apiGeneration';
import type { ContainerConfig } from '@/sdk/models/container/ContainerState';

export interface AttachSupport {
	tty: boolean;
	stdin: boolean;
	stdinOnce: boolean;
}

type RouteParams = Record<string, string | undefined>;

export function attachSupport(
	apiGeneration: APIGeneration | undefined,
	config: ContainerConfig | undefined
): AttachSupport | undefined {
	if (apiGeneration !== 'v3' || typeof config?.openStdin !== 'boolean') return undefined;
	return {
		tty: config.tty === true,
		stdin: config.openStdin,
		stdinOnce: config.openStdin && config.stdinOnce === true
	};
}

export function attachNotice(support: AttachSupport): string {
	if (!support.stdin) return 'Read-only: stdin is closed for this container.';
	const shared = 'Input goes to the main process and is shared with other attached consoles.';
	return support.stdinOnce
		? `${shared} Stdin closes when you detach, which may stop the container.`
		: shared;
}

export function attachConfirmation(support: AttachSupport): string {
	return `${attachNotice(support)} Closing the terminal detaches without stopping it.`;
}

export function attachRouteParams(support: AttachSupport): RouteParams {
	return {
		mode: 'attach',
		tty: support.tty ? '1' : '0',
		stdin: support.stdin ? '1' : '0',
		once: support.stdinOnce ? '1' : '0'
	};
}

export function parseAttachRouteParams(params: RouteParams): AttachSupport | undefined {
	if (params.mode !== 'attach') return undefined;
	const stdin = params.stdin === '1';
	return { tty: params.tty === '1', stdin, stdinOnce: stdin && params.once === '1' };
}

export function canSendInput(support: AttachSupport | undefined): boolean {
	return support === undefined || support.stdin;
}

export function usesRawInput(support: AttachSupport | undefined): boolean {
	return support === undefined || (support.stdin && support.tty);
}
