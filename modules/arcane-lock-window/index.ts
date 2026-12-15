import { NativeModule, requireOptionalNativeModule } from 'expo';

export type LockWindowOptions = {
	enabled: boolean;
	locked: boolean;
	canRetry: boolean;
	buttonTitle: string;
	symbol: string;
	tintHex?: string;
	colorScheme?: 'light' | 'dark';
};

type ArcaneLockWindowEvents = { onUnlockPress: () => void };

declare class ArcaneLockWindowNativeModule extends NativeModule<ArcaneLockWindowEvents> {
	resume(locked: boolean): Promise<void>;
	update(options: LockWindowOptions): Promise<void>;
}

const native = requireOptionalNativeModule<ArcaneLockWindowNativeModule>('ArcaneLockWindow');

export const ArcaneLockWindow = {
	isLinked: native !== null,

	resume(locked: boolean) {
		void native?.resume?.(locked).catch(() => {});
	},

	update(options: LockWindowOptions) {
		void native?.update(options).catch(() => {});
	},

	addUnlockListener(listener: () => void): () => void {
		if (!native) return () => {};
		const subscription = native.addListener('onUnlockPress', listener);
		return () => subscription.remove();
	}
};
