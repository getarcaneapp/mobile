export type StepUpSheetProps = {
	isPresented: boolean;
	allowsPassword: boolean;
	allowsPasskey: boolean;
	allowsCode: boolean;
	authenticateWithPassword: (password: string) => Promise<string | undefined>;
	authenticateWithPasskey: () => Promise<string | undefined>;
	authenticateWithCode: (code: string) => Promise<string | undefined>;
	cancel: () => void;
	onDismissed: () => void;
};
