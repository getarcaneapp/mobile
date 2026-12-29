import { createModifier, createModifierWithEventListener } from '@expo/ui/swift-ui/modifiers';

export type SymbolRenderingModeType = 'monochrome' | 'hierarchical' | 'palette' | 'multicolor';

export const symbolRenderingMode = (mode: SymbolRenderingModeType) =>
	createModifier('symbolRenderingMode', { mode });

export const appAccentNavigationBar = (color: string) =>
	createModifier('appAccentNavigationBar', { color });

export type MoveDragEvent =
	| { phase: 'began'; itemID: string; position: number; height: number }
	| { phase: 'moved'; targetID?: string }
	| { phase: 'dropped'; targetID: string }
	| { phase: 'ended' };

export const moveDragSource = (scope: string, itemID: string, title: string) =>
	createModifier('moveDragSource', { scope, itemID, title });

export const moveDragSession = (scope: string, onEvent: (event: MoveDragEvent) => void) =>
	createModifierWithEventListener('moveDragSession', onEvent, { scope });

export const moveDropTarget = (scope: string, targetID: string) =>
	createModifier('moveDropTarget', { scope, targetID });
