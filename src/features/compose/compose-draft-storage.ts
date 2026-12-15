import { Keys, storage } from '@/core/storage';

import { createComposeDraftStore } from './model/compose-draft-store';

export const composeDraftStore = createComposeDraftStore({
	adapter: {
		getString: (key) => storage.string(key),
		set: (key, value) => storage.set(key, value),
		remove: (key) => storage.remove(key)
	},
	storageKey: Keys.composeDrafts
});
