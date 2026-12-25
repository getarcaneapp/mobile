export function latestRun() {
	let current = 0;
	return () => {
		current += 1;
		const run = current;
		return () => run === current;
	};
}
