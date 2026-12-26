import fs from 'node:fs';
import path from 'node:path';

import { withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';

function withReleaseAction(xml: string, action: string): string {
	const start = xml.indexOf(`<${action}`);
	const end = xml.indexOf('>', start);
	if (start < 0 || end < 0) return xml;
	const tag = xml
		.slice(start, end)
		.replace('buildConfiguration = "Debug"', 'buildConfiguration = "Release"');
	return xml.slice(0, start) + tag + xml.slice(end);
}

const withReleaseScheme: ConfigPlugin = (config) =>
	withDangerousMod(config, [
		'ios',
		(config) => {
			const root = config.modRequest.platformProjectRoot;
			const schemes = path.join(
				root,
				`${config.modRequest.projectName}.xcodeproj`,
				'xcshareddata',
				'xcschemes'
			);
			if (!fs.existsSync(schemes)) return config;
			for (const file of fs.readdirSync(schemes).filter((name) => name.endsWith('.xcscheme'))) {
				const schemePath = path.join(schemes, file);
				const xml = fs.readFileSync(schemePath, 'utf8');
				fs.writeFileSync(
					schemePath,
					withReleaseAction(withReleaseAction(xml, 'LaunchAction'), 'ArchiveAction')
				);
			}
			return config;
		}
	]);

export default withReleaseScheme;
