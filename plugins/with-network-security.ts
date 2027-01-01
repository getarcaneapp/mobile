import fs from 'node:fs';
import path from 'node:path';

import {
	AndroidConfig,
	withAndroidManifest,
	withDangerousMod,
	type ConfigPlugin
} from 'expo/config-plugins';

const RESOURCE = 'network_security_config';

const NETWORK_SECURITY_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="user" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

const withNetworkSecurityResource: ConfigPlugin = (config) =>
	withDangerousMod(config, [
		'android',
		(mod) => {
			const directory = path.join(
				mod.modRequest.platformProjectRoot,
				'app',
				'src',
				'main',
				'res',
				'xml'
			);
			fs.mkdirSync(directory, { recursive: true });
			fs.writeFileSync(path.join(directory, `${RESOURCE}.xml`), NETWORK_SECURITY_XML);
			return mod;
		}
	]);

const withNetworkSecurity: ConfigPlugin = (config) =>
	withAndroidManifest(withNetworkSecurityResource(config), (mod) => {
		const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
		application.$['android:networkSecurityConfig'] = `@xml/${RESOURCE}`;
		return mod;
	});

export default withNetworkSecurity;
