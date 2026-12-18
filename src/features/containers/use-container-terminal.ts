import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import {
	boundedAttach,
	boundedExec,
	type BoundedTerminalSession
} from '@/core/networking/bounded-streams';
import {
	TerminalOutputFollowBehavior,
	TerminalOutputProcessor,
	type TerminalOutputLine
} from '@/core/terminal-output-processor';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { TerminalSize } from '@/sdk/streaming/TerminalSession';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { canSendInput, usesRawInput, type AttachSupport } from './terminal-mode';

export const terminalShells = ['/bin/sh', '/bin/bash', '/bin/zsh', '/bin/ash'] as const;

const flushIntervalMs = 50;

type PumpResult = { kind: 'finished' } | { kind: 'stale' } | { kind: 'failed'; message: string };

async function pumpTerminalOutput(
	terminal: BoundedTerminalSession,
	processor: TerminalOutputProcessor,
	publish: () => void,
	isCurrent: () => boolean,
	replyToQueries: boolean
): Promise<PumpResult> {
	let lastFlush: number | undefined;
	let pendingTimer: ReturnType<typeof setTimeout> | undefined;
	try {
		for await (const chunk of terminal.output) {
			if (!isCurrent()) return { kind: 'stale' };
			const replies = processor.append(chunk);
			if (replyToQueries)
				for (let i = 0; i < replies; i++) void terminal.send('\u001b[1;1R').catch(() => {});
			const now = Date.now();
			if (lastFlush === undefined || now - lastFlush >= flushIntervalMs) {
				publish();
				lastFlush = now;
			} else if (pendingTimer === undefined) {
				pendingTimer = setTimeout(() => {
					pendingTimer = undefined;
					if (isCurrent()) publish();
				}, flushIntervalMs);
			}
		}
	} catch (error) {
		if (!isCurrent() || isCancellation(error)) return { kind: 'stale' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
	return { kind: 'finished' };
}

async function openTerminal(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	containerID: string,
	attach: AttachSupport | undefined,
	shell: string,
	size: TerminalSize | undefined
): Promise<{ terminal: BoundedTerminalSession } | { error: unknown }> {
	try {
		const terminal = attach
			? await boundedAttach(client, { envID: environmentID, id: containerID })
			: await boundedExec(client, { envID: environmentID, id: containerID, shell, size });
		return { terminal };
	} catch (error) {
		return { error };
	}
}

export function useContainerTerminal(
	environmentID: EnvironmentID,
	containerID: string,
	attach?: AttachSupport
) {
	const canSend = canSendInput(attach);
	const rawInput = usesRawInput(attach);
	const [outputLines, setOutputLines] = useState<TerminalOutputLine[]>([]);
	const [outputRevision, setOutputRevision] = useState(0);
	const [shell, setShell] = useState<string>('/bin/sh');
	const [connectError, setConnectError] = useState<string>();
	const [isConnecting, setIsConnecting] = useState(false);
	const [isConnected, setIsConnected] = useState(false);
	const [processor] = useState(() => new TerminalOutputProcessor());
	const [follow] = useState(() => new TerminalOutputFollowBehavior());
	const session = useRef<BoundedTerminalSession | undefined>(undefined);
	const size = useRef<TerminalSize | undefined>(undefined);
	const generation = useRef(0);
	const state = useRef({ isConnected, isConnecting });
	useLayoutEffect(() => {
		state.current = { isConnected, isConnecting };
	});

	const publish = useCallback(() => {
		setOutputLines(processor.lineSnapshot());
		setOutputRevision((r) => r + 1);
	}, [processor]);

	const teardown = useCallback(async () => {
		generation.current += 1;
		const current = session.current;
		session.current = undefined;
		setIsConnected(false);
		setIsConnecting(false);
		await current?.close();
	}, []);

	const consumeOutput = useCallback(
		async (terminal: BoundedTerminalSession, run: number) => {
			const isCurrent = () => run === generation.current;
			const ended = await pumpTerminalOutput(terminal, processor, publish, isCurrent, rawInput);
			if (!isCurrent()) return;
			if (ended.kind === 'stale') return;
			setConnectError(
				ended.kind === 'failed' ? `Disconnected: ${ended.message}` : 'Terminal session ended.'
			);
			processor.finish();
			publish();
			setIsConnected(false);
		},
		[processor, publish, rawInput]
	);

	const connect = useCallback(
		async (requestedShell?: string) => {
			const client = useClientManager.getState().client;
			if (!client) {
				setConnectError('Not connected to a server.');
				return;
			}
			if (!requestedShell && (state.current.isConnected || state.current.isConnecting)) return;
			state.current = { isConnected: false, isConnecting: true };
			setIsConnecting(true);
			setConnectError(undefined);
			const run = ++generation.current;
			const execShell = requestedShell ?? shell;
			const execSize = size.current;
			const opened = await openTerminal(
				client,
				environmentID,
				containerID,
				attach,
				execShell,
				execSize
			);
			if (run !== generation.current) {
				if ('terminal' in opened) await opened.terminal.close().catch(() => {});
				return;
			}
			if ('error' in opened) {
				setConnectError(friendlyErrorMessage(opened.error));
				setIsConnecting(false);
				return;
			}
			const terminal = opened.terminal;
			processor.clear();
			setOutputLines([]);
			follow.resume();
			session.current = terminal;
			if (size.current && rawInput) void terminal.resize(size.current).catch(() => {});
			setIsConnected(true);
			setIsConnecting(false);
			void consumeOutput(terminal, run);
		},
		[environmentID, containerID, attach, rawInput, shell, processor, follow, consumeOutput]
	);

	const connectOnMount = useEffectEvent(() => void connect());
	const teardownOnUnmount = useEffectEvent(() => void teardown());
	useEffect(() => {
		connectOnMount();
		return () => teardownOnUnmount();
	}, []);

	const send = (text: string) => {
		if (!canSend) return;
		void session.current?.send(text).catch(() => {});
	};

	const resize = (cols: number, rows: number) => {
		if (cols < 1 || rows < 1) return;
		if (size.current?.cols === cols && size.current.rows === rows) return;
		size.current = { cols, rows };
		if (!rawInput) return;
		void session.current?.resize({ cols, rows }).catch(() => {});
	};

	return {
		outputLines,
		outputRevision,
		canSend,
		rawInput,
		shell,
		selectShell: (next: string) => {
			if (next === shell) return;
			setShell(next);
			void teardown().then(() => connect(next));
		},
		connectError,
		isConnecting,
		isConnected,
		follow,
		connect: () => void connect(),
		teardown,
		send,
		resize,
		copyAllOutput: async () => {
			const text = processor.snapshot().fullText;
			if (text === '') return;
			await Clipboard.setStringAsync(text);
			showToast(Toasts.copied());
		},
		clearOutput: () => {
			processor.clear();
			setOutputLines([]);
			follow.resume();
			setOutputRevision((r) => r + 1);
		}
	};
}
