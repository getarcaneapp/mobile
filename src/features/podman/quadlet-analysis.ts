export type QuadletDiagnosticSeverity = 'error' | 'warning';

export interface QuadletDiagnostic {
	line: number;
	from: number;
	to: number;
	severity: QuadletDiagnosticSeverity;
	message: string;
	fix?: string;
}

const shared = 'ContainersConfModule GlobalArgs PodmanArgs ServiceName';
const sections: Record<string, string[]> = Object.fromEntries(
	Object.entries({
		Container: `${shared} AddCapability AddDevice AddHost Annotation AppArmor AutoUpdate CgroupsMode ContainerName DNS DNSOption DNSSearch DropCapability Entrypoint Environment EnvironmentFile EnvironmentHost Exec ExposeHostPort GIDMap Group GroupAdd HealthCmd HealthInterval HealthLogDestination HealthMaxLogCount HealthMaxLogSize HealthOnFailure HealthRetries HealthStartPeriod HealthStartupCmd HealthStartupInterval HealthStartupRetries HealthStartupSuccess HealthStartupTimeout HealthTimeout HostName HttpProxy Image IP IP6 Label LogDriver LogOpt Mask Memory Mount Network NetworkAlias NoNewPrivileges Notify PidsLimit Pod PublishPort Pull ReadOnly ReadOnlyTmpfs ReloadCmd ReloadSignal Retry RetryDelay Rootfs RunInit SeccompProfile Secret SecurityLabelDisable SecurityLabelFileType SecurityLabelLevel SecurityLabelNested SecurityLabelType ShmSize StartWithPod StopSignal StopTimeout SubGIDMap SubUIDMap Sysctl Timezone Tmpfs UIDMap Ulimit Unmask User UserNS Volume WorkingDir`,
		Pod: `${shared} AddHost DNS DNSOption DNSSearch ExitPolicy GIDMap HostName IP IP6 Label Network NetworkAlias PodName PublishPort ShmSize StopTimeout SubGIDMap SubUIDMap UIDMap UserNS Volume`,
		Kube: `${shared} AutoUpdate ConfigMap ExitCodePropagation KubeDownForce LogDriver Network PublishPort SetWorkingDirectory UserNS Yaml`,
		Network: `${shared} DisableDNS DNS Driver Gateway InterfaceName Internal IPAMDriver IPRange IPv6 Label NetworkDeleteOnStop NetworkName Options Subnet`,
		Volume: `${shared} Copy Device Driver Group Image Label Options Type User VolumeName`,
		Build: `${shared} Annotation Arch AuthFile BuildArg DNS DNSOption DNSSearch Environment File ForceRM GroupAdd IgnoreFile ImageTag Label Network Pull Retry RetryDelay Secret SetWorkingDirectory Target TLSVerify Variant Volume`,
		Image: `${shared} AllTags Arch AuthFile CertDir Creds DecryptionKey Image ImageTag OS Policy Retry RetryDelay TLSVerify Variant`,
		Artifact: `${shared} Artifact AuthFile CertDir Creds DecryptionKey Quiet Retry RetryDelay TLSVerify`,
		Quadlet: 'DefaultDependencies',
		Unit: 'Description Documentation Wants Requires After Before Conflicts PartOf BindsTo ConditionPathExists StartLimitIntervalSec StartLimitBurst',
		Service:
			'Restart RestartSec TimeoutStartSec TimeoutStopSec Type ExecStartPre ExecStartPost ExecStopPost Environment EnvironmentFile MemoryMax CPUQuota User Group RemainAfterExit',
		Install: 'WantedBy RequiredBy Alias Also'
	}).map(([section, keys]) => [section, keys.split(' ')])
);
const generic = ['Unit', 'Service', 'Install', 'Quadlet'];
const required: Record<string, string> = {
	Image: 'Image',
	Artifact: 'Artifact',
	Kube: 'Yaml',
	Build: 'ImageTag'
};
const flags = new Set(
	'EnvironmentHost HttpProxy NoNewPrivileges ReadOnly ReadOnlyTmpfs RunInit SecurityLabelDisable SecurityLabelNested StartWithPod KubeDownForce DisableDNS Internal IPv6 NetworkDeleteOnStop Copy ForceRM TLSVerify AllTags Quiet DefaultDependencies RemainAfterExit'.split(
		' '
	)
);
const restartValues = [
	'no',
	'always',
	'on-failure',
	'on-success',
	'on-abnormal',
	'on-abort',
	'on-watchdog'
];
const portPattern = /^(?:(?:\[[^\]]+\]|[\d.]+):)?(?:[\d-]*:)?\d+(?:-\d+)?(?:\/(?:tcp|udp|sctp))?$/;

const sectionName = (type: string) => type.charAt(0).toUpperCase() + type.slice(1);

function closeKey(key: string, options: string[]): string | undefined {
	const a = key.toLowerCase();
	const matches = options.filter((option) => {
		const b = option.toLowerCase();
		if (Math.abs(a.length - b.length) > 1) return false;
		let i = 0;
		while (i < a.length && a[i] === b[i]) i += 1;
		return a.slice(i + Number(a.length >= b.length)) === b.slice(i + Number(b.length >= a.length));
	});
	return matches.length === 1 ? matches[0] : undefined;
}

export function analyzeQuadlet(source: string, type: string): QuadletDiagnostic[] {
	const diagnostics: QuadletDiagnostic[] = [];
	const expected = sectionName(type);
	const settings = new Set<string>();
	let section = '';
	let offset = 0;
	let main: { line: number; from: number } | undefined;
	let continuation = false;
	source.split('\n').forEach((raw, index) => {
		const line = index + 1;
		const text = raw.trim();
		const from = offset + raw.indexOf(text);
		const to = from + text.length;
		offset += raw.length + 1;
		if (!text || /^[#;]/.test(text)) return;
		const continued = continuation;
		continuation = text.endsWith('\\');
		if (continued) return;
		const header = /^\[([^\]]+)\]$/.exec(text)?.[1];
		if (header !== undefined) {
			section = header;
			if (section === expected) main = { line, from };
			if (!generic.includes(section) && section !== expected && !section.startsWith('X-'))
				diagnostics.push({
					line,
					from,
					to,
					severity: 'warning',
					message: `[${section}] does not belong in a .${type} file.`
				});
			return;
		}
		const assignment = /^([\w.-]+)\s*=\s*(.*)$/.exec(text);
		const key = assignment?.[1];
		if (!section || !key) {
			diagnostics.push({
				line,
				from,
				to,
				severity: 'error',
				message: 'Expected a section header or a Key=value directive.'
			});
			return;
		}
		const value = assignment?.[2] ?? '';
		if (section === expected || generic.includes(section)) {
			if (value) settings.add(key);
			else settings.delete(key);
		}
		const options = Object.hasOwn(sections, section) ? sections[section] : undefined;
		if (!options) return;
		if (!options.includes(key)) {
			const fix = closeKey(key, options);
			if (fix || !generic.includes(section) || section === 'Quadlet')
				diagnostics.push({
					line,
					from,
					to: from + key.length,
					severity: 'warning',
					message: `Unknown directive ${key} in [${section}]. Check the agent’s Podman version.`,
					fix
				});
			return;
		}
		if (!value || continuation || /[%$"']/.test(value)) return;
		const valueRange = { line, from: to - value.length, to };
		if (flags.has(key) && !/^(?:true|false|yes|no|1|0|on|off)$/i.test(value))
			diagnostics.push({
				...valueRange,
				severity: 'error',
				message: 'Expected one of: true, false.'
			});
		if (key === 'Restart' && !restartValues.includes(value))
			diagnostics.push({
				...valueRange,
				severity: 'error',
				message: `Expected one of: ${restartValues.join(', ')}.`
			});
		if (key === 'PublishPort' && !portPattern.test(value))
			diagnostics.push({
				line,
				from,
				to,
				severity: 'warning',
				message:
					'Use containerPort, hostPort:containerPort or IP:hostPort:containerPort, for example 8080:80.'
			});
	});
	if (!main)
		diagnostics.push({
			line: 1,
			from: 0,
			to: Math.min(source.length, 1),
			severity: 'error',
			message: `A .${type} file needs a [${expected}] section.`
		});
	else {
		const location = { line: main.line, from: main.from, to: main.from + expected.length + 2 };
		const key = required[expected];
		if (key && !settings.has(key))
			diagnostics.push({
				...location,
				severity: 'error',
				message: `Set ${key} in [${expected}].`
			});
		if (expected === 'Container' && settings.has('Image') === settings.has('Rootfs'))
			diagnostics.push({
				...location,
				severity: 'error',
				message: 'Set either Image or Rootfs in [Container], not both.'
			});
	}
	return diagnostics;
}

export const hasQuadletErrors = (diagnostics: readonly QuadletDiagnostic[]) =>
	diagnostics.some((diagnostic) => diagnostic.severity === 'error');

export function applyQuadletFix(source: string, diagnostic: QuadletDiagnostic): string {
	if (diagnostic.fix === undefined) return source;
	return source.slice(0, diagnostic.from) + diagnostic.fix + source.slice(diagnostic.to);
}
