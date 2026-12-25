type Listener = () => void;

export function accessibilitySetting(source: {
	read: () => Promise<boolean>;
	listen: (change: (enabled: boolean) => void) => void;
}) {
	const listeners = new Set<Listener>();
	let value: boolean | undefined;
	let started = false;

	const apply = (enabled: boolean) => {
		if (enabled === value) return;
		value = enabled;
		for (const listener of listeners) listener();
	};

	return {
		subscribe: (listener: Listener) => {
			listeners.add(listener);
			if (!started) {
				started = true;
				source.listen(apply);
				void source.read().then(apply, () => {});
			}
			return () => {
				listeners.delete(listener);
			};
		},
		current: () => value
	};
}
