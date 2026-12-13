import { create } from 'zustand';

type ProjectTransferSupportState = {
	unsupportedServers: Readonly<Record<string, true>>;
	markUnsupported: (serverURL: string) => void;
};

export const useProjectTransferSupport = create<ProjectTransferSupportState>((set) => ({
	unsupportedServers: {},
	markUnsupported: (serverURL) =>
		set((state) =>
			state.unsupportedServers[serverURL]
				? state
				: { unsupportedServers: { ...state.unsupportedServers, [serverURL]: true } }
		)
}));
