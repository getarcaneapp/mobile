export const listSnapshotMaxAgeMs = 5 * 60_000;
const maximumEntries = 32;

type Load = { key: string; resource: string };
type Entry = { resource: string; value: unknown; storedAt: number; stamp: number };

class ListSnapshotsImpl {
	private entries = new Map<string, Entry>();
	private pending = new Map<string, Load>();
	private nextStamp = 0;
	private holders = new Map<string, number>();

	begin(key: string, resource: string): Load {
		const load = { key, resource };
		this.pending.set(key, load);
		return load;
	}

	finish(load: Load): boolean {
		return this.pending.get(load.key) === load && this.pending.delete(load.key);
	}

	fresh<T>(key: string, now = Date.now()): T | undefined {
		return this.live(key, now)?.value as T | undefined;
	}

	stamp(key: string, now = Date.now()): number | undefined {
		return this.live(key, now)?.stamp;
	}

	age(key: string, now = Date.now()): number | undefined {
		const entry = this.live(key, now);
		return entry ? now - entry.storedAt : undefined;
	}

	store(load: Load, value: unknown, now = Date.now()): number | undefined {
		if (!this.finish(load)) return undefined;
		const { key, resource } = load;
		for (const [existing, entry] of this.entries) {
			const age = now - entry.storedAt;
			if (age < 0 || age >= listSnapshotMaxAgeMs) this.entries.delete(existing);
		}
		this.entries.delete(key);
		while (this.entries.size >= maximumEntries) {
			const oldest = this.entries.keys().next();
			if (oldest.done) break;
			this.entries.delete(oldest.value);
		}
		this.nextStamp += 1;
		this.entries.set(key, { resource, value, storedAt: now, stamp: this.nextStamp });
		return this.nextStamp;
	}

	replace(key: string, value: unknown, stamp: number, now = Date.now()): boolean {
		const entry = this.live(key, now);
		if (!entry || entry.stamp !== stamp || this.pending.has(key)) return false;
		entry.value = value;
		return true;
	}

	hold(key: string): () => void {
		this.holders.set(key, (this.holders.get(key) ?? 0) + 1);
		let released = false;
		return () => {
			if (released) return;
			released = true;
			const count = (this.holders.get(key) ?? 0) - 1;
			if (count > 0) this.holders.set(key, count);
			else this.holders.delete(key);
		};
	}

	isHeld(key: string): boolean {
		return this.holders.has(key);
	}

	clearResource(resource: string) {
		for (const [key, load] of this.pending) {
			if (load.resource === resource) this.pending.delete(key);
		}
		for (const [key, entry] of this.entries) {
			if (entry.resource === resource) this.entries.delete(key);
		}
	}

	clear() {
		this.pending.clear();
		this.entries.clear();
	}

	private live(key: string, now: number): Entry | undefined {
		const entry = this.entries.get(key);
		if (!entry) return undefined;
		const age = now - entry.storedAt;
		if (age < 0 || age >= listSnapshotMaxAgeMs) {
			this.entries.delete(key);
			return undefined;
		}
		return entry;
	}
}

export const ListSnapshots = new ListSnapshotsImpl();
