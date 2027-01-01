export type ReleaseNoteBadge = 'premium' | 'preview';
export const releaseTargetLabels = { v2: 'v2', v3: 'v3', both: 'v2 + v3' } as const;
export type ReleaseNoteBullet = {
	text: string;
	badge?: ReleaseNoteBadge;
	appliesTo?: keyof typeof releaseTargetLabels;
};
export type ReleaseNote = {
	version: string;
	new?: ReleaseNoteBullet[];
	changed?: ReleaseNoteBullet[];
	removed?: ReleaseNoteBullet[];
	fixed?: ReleaseNoteBullet[];
};

export const releaseNotes: ReleaseNote[] = [
	{
		version: '0.16.2',
		new: [
			{
				text: 'Authenticator app codes for two-factor sign-in and identity checks.',
				appliesTo: 'v3'
			},
			{ text: 'Start and Stop for Swarm stacks.', appliesTo: 'v3' },
			{
				text: 'Create dashboard widgets for filtered lists, containers, projects and agents.',
				appliesTo: 'v3'
			},
			{ text: 'Widgets created on the web show on the dashboard.', appliesTo: 'v3' },
			{
				text: 'Container, image, CPU, memory, disk and volume dashboard widgets.',
				appliesTo: 'both'
			},
			{
				text: 'Project, network, temperature and vulnerability dashboard widgets.',
				appliesTo: 'v3'
			}
		],
		changed: [
			{ text: 'Redesigned dashboard widgets to match Diagnostics.', appliesTo: 'both' },
			{ text: 'Pinned can be moved or hidden like any other widget.', appliesTo: 'both' },
			{ text: 'One compact banner for unavailable agents.', appliesTo: 'both' }
		],
		fixed: [
			{ text: 'Color codes showing as text in logs and deployment output.', appliesTo: 'both' },
			{ text: 'Adding more than one passkey being unavailable.', appliesTo: 'both' },
			{ text: 'A wrong password when confirming your identity signing you out.', appliesTo: 'both' }
		]
	},
	{
		version: '0.16.1',
		new: [
			{
				text: 'App Information page with app, server and framework versions.',
				appliesTo: 'both'
			},
			{ text: 'Activities page in More.', appliesTo: 'both' },
			{
				text: 'Drag a project onto another agent to move it.',
				badge: 'preview',
				appliesTo: 'v3'
			}
		],
		changed: [
			{ text: 'Redesigned Diagnostics with live charts and detail pages.', appliesTo: 'both' },
			{
				text: 'Deployments show progress per service, with the log one tap away.',
				appliesTo: 'both'
			},
			{ text: 'Redesigned Security overview with interactive charts.', appliesTo: 'both' },
			{ text: 'Patch Images opens for the agent shown in Security.', appliesTo: 'both' },
			{ text: 'Matching charts, rings and usage bars across the app.', appliesTo: 'both' },
			{ text: 'Save is at the top right on every settings page.', appliesTo: 'both' },
			{ text: 'Material 3 Expressive menus on Android.', appliesTo: 'both' },
			{ text: 'Local network permission prompt on Android 17.', appliesTo: 'both' },
			{
				text: 'Progress messages fill with the loading animation from Arcane on the web.',
				appliesTo: 'both'
			},
			{
				text: 'Activity History settings moved to Server Settings as Activity Retention.',
				appliesTo: 'both'
			},
			{ text: 'Builds became Build Image, without its server settings.', appliesTo: 'both' },
			{ text: 'Full-screen Compose and .env editors in Create Project.', appliesTo: 'both' },
			{
				text: 'Server Settings row in More, including Git Repositories and Webhooks.',
				appliesTo: 'both'
			},
			{ text: 'Topology is a view in Networks.', appliesTo: 'both' },
			{ text: 'Agent Colors moved to Appearance.', appliesTo: 'both' },
			{ text: 'Tab bar labels on by default.', appliesTo: 'both' },
			{ text: 'One Jobs page, with each schedule edited from its job.', appliesTo: 'both' },
			{
				text: 'Schedules set by picking an interval, day or time, or custom cron.',
				appliesTo: 'both'
			},
			{ text: 'Container menus grouped, with Kill away from Delete.', appliesTo: 'both' },
			{ text: 'Needs Attention count tile renamed to Attention Count.', appliesTo: 'both' }
		],
		removed: [
			{ text: 'Timeouts page.', appliesTo: 'both' },
			{ text: 'Agent Tunnel and Branding pages.', appliesTo: 'v3' },
			{ text: 'OIDC Role Mappings and Federated Credentials pages.', appliesTo: 'both' },
			{ text: 'LDAP settings page.', appliesTo: 'v3' },
			{ text: 'Goroutines, GC Pauses and Actors in Diagnostics.', appliesTo: 'both' },
			{ text: 'Initializing or joining a swarm.', appliesTo: 'both' },
			{ text: 'Podman Kube page and Generate Kube YAML.', appliesTo: 'v3' }
		],
		fixed: [
			{ text: 'List titles covering rows while scrolling on iOS.', appliesTo: 'both' },
			{ text: 'Demo time left hard to read and off center on iOS.', appliesTo: 'both' },
			{ text: 'Confirmation dialogs opening behind sheets on iOS.', appliesTo: 'both' },
			{ text: 'Memory usage missing for containers that just started.', appliesTo: 'v3' },
			{ text: 'Downloads continuing after leaving the screen.', appliesTo: 'both' },
			{ text: 'Failed downloads showing a raw HTTP status.', appliesTo: 'both' },
			{ text: 'What’s New blocking the app after the session ended.', appliesTo: 'both' },
			{ text: 'Needs Attention popover text all in the accent color on iOS.', appliesTo: 'both' },
			{ text: 'Security patch and export buttons missing on iOS.', appliesTo: 'both' },
			{ text: 'Building images with Depot always failing.', appliesTo: 'both' },
			{ text: 'Failed form submissions showing no visible error.', appliesTo: 'both' },
			{ text: 'Unsaved changes lost without a warning when leaving a page.', appliesTo: 'both' },
			{ text: 'Editing a project container not linking to its project.', appliesTo: 'both' },
			{ text: 'Number fields hard to type in and stuck behind the keypad.', appliesTo: 'both' },
			{ text: 'Discord asking for a webhook ID and token instead of the URL.', appliesTo: 'both' },
			{ text: 'Old join tokens still showing after leaving a swarm.', appliesTo: 'both' },
			{
				text: 'Locked swarms showing as not in a swarm, with no way to unlock.',
				appliesTo: 'both'
			},
			{ text: 'Automation schedules not saving.', appliesTo: 'v3' },
			{ text: 'New backup policies rejected for their default schedule.', appliesTo: 'v3' },
			{ text: 'Ports listed twice, once for IPv4 and once for IPv6.', appliesTo: 'both' },
			{ text: 'Sign-in page not loading on Mac with local DNS.', appliesTo: 'both' }
		]
	},
	{
		version: '0.16.0',
		new: [{ text: 'Time left and an End button during the demo.', appliesTo: 'both' }],
		changed: [
			{ text: 'Container and project shortcuts require an unlocked iPhone.', appliesTo: 'both' }
		],
		fixed: [
			{
				text: 'Lost connections, copied server links and IPv6 addresses not handled.',
				appliesTo: 'both'
			},
			{ text: 'Blank screen after signing in or starting the demo.', appliesTo: 'both' },
			{ text: 'Saved sign-ins lost while the device was locked.', appliesTo: 'both' },
			{ text: 'Changing custom headers signing you out.', appliesTo: 'both' },
			{ text: 'Saving authentication settings overwriting the OIDC secret.', appliesTo: 'v2' },
			{ text: 'Adding members to a group removing the existing ones.', appliesTo: 'v3' },
			{ text: 'API key, registry and account edits not saving correctly.', appliesTo: 'both' },
			{ text: 'Slack and Google Chat asking for saved credentials again.', appliesTo: 'both' },
			{ text: 'Webhooks and notifications saving to the wrong environment.', appliesTo: 'both' },
			{ text: 'Forms closing the screen behind them while saving.', appliesTo: 'both' },
			{
				text: 'Project file edits lost or blank after a failed load, reload or save.',
				appliesTo: 'both'
			},
			{ text: 'Logs repeating lines or dropping when returning to the app.', appliesTo: 'both' },
			{ text: 'Offline agents delaying or blanking dashboard counts.', appliesTo: 'both' },
			{ text: 'Swarm, Podman and job lists blanking on every refresh.', appliesTo: 'both' },
			{ text: 'App not reopening on Android after changing Firebase settings.', appliesTo: 'both' },
			{
				text: 'App Lock leaving the keyboard and hidden content reachable on iOS.',
				appliesTo: 'both'
			},
			{
				text: 'Widgets asking to reconnect and stale Live Activities looking active.',
				appliesTo: 'both'
			},
			{
				text: 'Assorted TalkBack, VoiceOver, Reduce Motion and tap target issues.',
				appliesTo: 'both'
			}
		]
	},
	{
		version: '0.15.4',
		new: [
			{
				text: 'Remote Live Activities on iOS with one switch, a local test and connection details.',
				appliesTo: 'both'
			}
		],
		changed: [
			{
				text: 'Smoother loading transitions, list placeholders and animated counts and filters.',
				appliesTo: 'both'
			},
			{ text: 'Global search opens with recent items and page shortcuts.', appliesTo: 'both' },
			{ text: 'Activity progress fills the toast behind the text.', appliesTo: 'both' }
		],
		fixed: [
			{ text: 'Lag in busy log streams and long lines of terminal output.', appliesTo: 'both' },
			{ text: 'Slow opening of large Compose files and network topologies.', appliesTo: 'both' },
			{ text: 'Slow image and volume details with many containers.', appliesTo: 'both' },
			{ text: 'Stale resource details after switching accounts or servers.', appliesTo: 'both' },
			{
				text: 'Resource lists showing older results after filtering or refreshing.',
				appliesTo: 'both'
			}
		]
	},
	{
		version: '0.15.3',
		fixed: [
			{ text: 'Search typing lag on resource lists, events and logs.', appliesTo: 'both' },
			{ text: 'Activities stuttering while an activity runs.', appliesTo: 'both' },
			{ text: 'Terminal stalling on heavy output.', appliesTo: 'both' },
			{ text: 'Log and terminal headers flickering while output streams.', appliesTo: 'both' },
			{ text: 'Typing lag in the Compose and file editors.', appliesTo: 'both' },
			{ text: 'Dashboard stuttering with many agents.', appliesTo: 'both' },
			{ text: 'Images tab hitching when opened.', appliesTo: 'both' },
			{ text: 'Paused logs shifting while new lines arrive.', appliesTo: 'both' },
			{
				text: 'Slow opening of large variable, layer, network and Inspect views.',
				appliesTo: 'both'
			},
			{ text: 'Operation sheet stuttering on long output.', appliesTo: 'both' },
			{
				text: 'Container and project icons blinking while scrolling.',
				appliesTo: 'both'
			},
			{ text: 'Black screen after OIDC or passkey sign-in on iOS.', appliesTo: 'both' }
		]
	},
	{
		version: '0.15.2',
		new: [
			{ text: 'Quick agent switching from the dashboard toolbar menu.', appliesTo: 'both' },
			{
				text: 'Logs and start, stop or restart actions on pinned dashboard items.',
				appliesTo: 'both'
			},
			{ text: 'Restore unsaved Compose and file drafts after interruptions.', appliesTo: 'both' },
			{ text: 'Go to Error for Compose and YAML validation errors.', appliesTo: 'both' },
			{ text: 'Review changes before saving and deploying project files.', appliesTo: 'both' }
		],
		changed: [
			{ text: 'Last updated time on the dashboard while offline.', appliesTo: 'both' },
			{
				text: 'Image pulls and updates show progress, failures, Retry and Activity Center.',
				appliesTo: 'both'
			},
			{
				text: 'Manual image builds show progress, failures, Retry and Activity Center.',
				appliesTo: 'v3'
			},
			{ text: 'Tab bar minimizes while scrolling down on iOS 26 and later.', appliesTo: 'both' }
		],
		fixed: [
			{ text: 'Android back gesture and button closing the app.', appliesTo: 'both' },
			{ text: 'Android keyboard covering the Compose and file editors.', appliesTo: 'both' },
			{ text: 'Android header menus not opening, including Sign Out.', appliesTo: 'both' }
		]
	},
	{
		version: '0.15.1',
		new: [
			{
				text: 'Search, filter by severity and inspect individual project and container logs.',
				appliesTo: 'both'
			},
			{ text: 'Pages, settings and recently opened results in global search.', appliesTo: 'both' },
			{ text: 'Resource search from More.', appliesTo: 'v3' },
			{
				text: 'Unhealthy container and offline agent shortcuts in Needs Attention.',
				appliesTo: 'both'
			},
			{ text: 'Reopen running project deployments from Activity Center.', appliesTo: 'both' },
			{ text: 'Adjustable terminal text size.', appliesTo: 'both' },
			{
				text: 'Apply settings to all agents or one, with mixed values shown per field.',
				appliesTo: 'v3'
			},
			{ text: 'Logs and terminal shortcuts in project service menus.', appliesTo: 'both' }
		],
		changed: [
			{
				text: 'Remove active filters and clear searches directly from resource lists.',
				appliesTo: 'both'
			},
			{ text: 'Agent names on project and container details.', appliesTo: 'both' },
			{
				text: 'Health and ports near the top of container details, with address copying.',
				appliesTo: 'both'
			},
			{ text: 'Container rows show actions in progress.', appliesTo: 'both' },
			{ text: 'Stopped containers excluded from Needs Attention.', appliesTo: 'both' },
			{
				text: 'Larger terminal and editor controls and clearer terminal session status.',
				appliesTo: 'both'
			}
		],
		fixed: [
			{ text: 'Full swipes starting or stopping containers on iOS.', appliesTo: 'both' },
			{
				text: 'Navigation labels and picker values using the accent color on iOS.',
				appliesTo: 'both'
			},
			{
				text: 'Missing brackets around IPv6 addresses in container port mappings.',
				appliesTo: 'both'
			},
			{ text: 'Unsaved project drafts discarded without confirmation.', appliesTo: 'both' },
			{
				text: 'Push setup failing after the relay rejects a saved device registration.',
				appliesTo: 'both'
			},
			{
				text: 'Missing retry actions on container, project and dashboard loading errors.',
				appliesTo: 'both'
			}
		]
	},
	{
		version: '0.15.0',
		new: [
			{
				text: 'Compare Compose revisions and restore a draft before saving or deploying.',
				appliesTo: 'v3'
			},
			{ text: 'Project CPU, memory, network and disk I/O history.', appliesTo: 'v3' },
			{ text: 'Global search across resources from the dashboard toolbar.', appliesTo: 'v3' },
			{ text: 'Agent filter across resource lists, saved per server.', appliesTo: 'both' },
			{ text: 'Group containers by status, project or agent, and filter by Unhealthy.' },
			{ text: 'Choose which stats show on dashboard agent cards.', appliesTo: 'both' },
			{ text: 'Attach to a container’s main process from the container menu.', appliesTo: 'v3' },
			{ text: 'Quadlet previews, systemd journal and editor checks.', appliesTo: 'v3' },
			{ text: 'Git backup and two-way sync with conflict resolution for projects.' },
			{ text: 'Manual image builds with BuildKit, Depot and per-agent defaults.', appliesTo: 'v3' },
			{
				text: 'Compare settings and automation schedules across online agents.',
				appliesTo: 'both'
			},
			{
				text: 'Image patch refresh, approval, rollback and pruning after updates.',
				appliesTo: 'v3'
			},
			{
				text: 'GitOps drift checks, changed-files syncs and saved Git credentials.',
				appliesTo: 'v3'
			},
			{ text: 'Webhooks that trigger several projects or GitOps syncs.', appliesTo: 'v3' },
			{ text: 'Notifications for successful and failed deployments.', appliesTo: 'v3' },
			{
				text: 'Opt-in host bind mounts for project backups and in-place restores.',
				appliesTo: 'v3'
			}
		],
		changed: [
			{
				text: 'Separate Configuration and Services tabs and a compact project editor.',
				appliesTo: 'both'
			},
			{
				text: 'Agent settings grouped by category with a separate screen for each automation.',
				appliesTo: 'both'
			},
			{
				text: 'Rounded Arcane logo on App Lock and server compatibility badges in What’s New.',
				appliesTo: 'both'
			},
			{ text: 'Per-page agent pickers replaced by a shared agent filter.', appliesTo: 'both' },
			{ text: 'System Prune moved from the dashboard toolbar to the agent menu.' }
		],
		fixed: [
			{ text: 'App Lock flickering and showing a spinner during authentication.' },
			{ text: 'Offline agents selectable in job schedules.', appliesTo: 'both' },
			{ text: 'Podman hidden unless the active agent runs Podman.', appliesTo: 'v3' }
		]
	},
	{
		version: '0.14.0',
		new: [
			{
				text: 'Project backups with volumes, schedules and restore as a new project.',
				appliesTo: 'v3'
			},
			{
				text: 'Export, import, copy or move projects with their volumes between environments.'
			},
			{
				text: 'Metrics history, host temperatures and threshold alerts for agents.',
				appliesTo: 'v3'
			},
			{
				text: 'Notifications for container OOM kills, crashes and failing health checks.'
			},
			{
				text: 'User groups, group claim mappings and resource-scoped role assignments.'
			},
			{
				text: 'LDAP settings with Sync Now, and LDAP sign-in when local login is off.'
			},
			{
				text: 'Secret providers for variables, with a Secrets tab.',
				appliesTo: 'v3'
			},
			{
				text: 'Backup storage statistics and recovery key verification.',
				appliesTo: 'v3'
			},
			{
				text: 'Update overview with a daily trend and the most updated containers.'
			},
			{
				text: 'Projects and Swarm stacks using an image on image detail.'
			},
			{
				text: 'Readable Traefik, Compose, OCI, Ofelia and Arcane labels.'
			},
			{
				text: 'Force Update for Swarm services and stacks, and Swarm task hostnames option.'
			},
			{
				text: 'GitOps redeploy policy, compose override file and sync environment variables.'
			},
			{
				text: 'Markdown preview for project files, and event links to their resources.'
			}
		],
		changed: [
			{
				text: 'Project links show their label or host.'
			},
			{
				text: 'Actions granted on specific resources show in their lists.'
			}
		],
		fixed: [
			{
				text: 'Project backups in system backup history offering system restore actions.'
			},
			{
				text: 'Dashboard Usage chart waiting forever when live stats fail to connect.'
			}
		]
	},
	{
		version: '0.13.1',
		new: [
			{
				text: 'Blocked image updates show the reason on container detail.',
				appliesTo: 'v3'
			}
		],
		changed: [
			{
				text: 'GitOps webhooks pick the sync from a list.'
			},
			{
				text: 'Volume backups show as compact rows with an actions menu on iOS.'
			}
		],
		removed: [
			{
				text: 'Docker, Entrypoint and User rows on image detail.'
			}
		],
		fixed: [
			{
				text: 'Edit, Swarm and environment settings controls missing for non-admins.',
				appliesTo: 'v3'
			},
			{
				text: 'Editing role assignments widening resource-scoped grants.',
				appliesTo: 'v3'
			},
			{
				text: 'Dashboard counts and action items going stale.',
				appliesTo: 'v3'
			},
			{
				text: 'Container stats not matching the list, and streaming while hidden.'
			},
			{
				text: 'Container detail breaking after Redeploy or Update, and stale uptime.'
			},
			{
				text: 'Wrong ports, start dates, CVSS scores, updater statuses and expiring key counts.'
			},
			{
				text: 'Image Updates missing images beyond the first page, and digest pulls using latest.'
			},
			{
				text: 'Webhooks list stopping at 20 and mixing environments.',
				appliesTo: 'v3'
			},
			{
				text: 'Swarm configs and secrets stopping at 20 items, and server job runs not showing.'
			},
			{
				text: 'Partially running projects missing Stop and Restart.'
			},
			{
				text: 'Bidirectional GitOps projects locked read-only, with backup state hidden.'
			},
			{
				text: 'Clearing a display name, email, description or OIDC field not saving.'
			},
			{
				text: 'Lists jumping to page one, blanking while searching, or hiding load errors.'
			},
			{
				text: 'Git repository Delete running without confirmation.'
			},
			{
				text: 'Android date picker opening on the wrong day.'
			},
			{
				text: 'Assorted visual and tap target issues.'
			}
		]
	},
	{
		version: '0.13.0',
		new: [
			{
				text: 'Firebase settings for push notifications in App Settings on Android.'
			},
			{
				text: 'Custom HTTP headers on connection profiles for proxies like Cloudflare Access.'
			},
			{
				text: 'App Lock with Face ID, Touch ID or the device passcode.'
			},
			{
				text: 'Shortcuts and Siri actions to open, start, stop or redeploy containers and projects.'
			},
			{
				text: 'Control Center controls for containers, projects and Arcane sections on iOS.'
			},
			{
				text: 'Containers and projects in Spotlight search on iOS.'
			},
			{
				text: 'Home Screen quick actions for Dashboard, Containers, Projects and Updates.'
			},
			{
				text: 'Sidebar on iPad and navigation rail on Android tablets.'
			},
			{
				text: 'Podman section with pods, quadlets, Kube YAML, secrets and auto-update.',
				appliesTo: 'v3'
			},
			{
				text: 'Live Activities for system backups and restores.'
			},
			{
				text: 'Branding: upload or remove the logo, favicon and app icon.',
				appliesTo: 'v3'
			},
			{
				text: 'Agent Tunnel settings for HTTP/2 and stream buffer windows.',
				appliesTo: 'v3'
			},
			{
				text: 'Diagnostics with live runtime stats, connections, actors, goroutines and logs.'
			},
			{
				text: 'Project links show their labels.'
			}
		],
		changed: [
			{
				text: 'Resource lists preload after connecting and reopen without a loading screen.'
			},
			{
				text: 'App icons redrawn from the Arcane logo on plain backgrounds.'
			},
			{
				text: 'More shows pages as tiles, with settings and What’s New in the toolbar.'
			},
			{
				text: 'Preview Features moved into App Settings.'
			},
			{
				text: 'Image pulls show combined progress across all layers.'
			},
			{
				text: 'Project builds show the current build step and progress.'
			},
			{
				text: 'Agent updates appear as a banner at the top of the Dashboard.'
			}
		],
		fixed: [
			{
				text: 'Projects failing to load when a project has labeled URLs.'
			},
			{
				text: 'Live Activities going stale during long operations.'
			},
			{
				text: 'Agent upgrades only updating the manager.',
				appliesTo: 'v3'
			},
			{
				text: 'Toasts sitting wider than the tab bar on iOS.'
			}
		]
	},
	{
		version: '0.12.1',
		new: [
			{
				text: 'Light, dark or system theme in Appearance settings.'
			}
		],
		changed: [
			{
				text: 'More shows resources as tiles, grouped by purpose, without pinned tabs.'
			},
			{
				text: 'More is a separate button beside the tab bar on iOS.'
			},
			{
				text: 'Network Topology fits the phone, with containers stacked under each network.'
			},
			{
				text: 'Show Advanced Features renamed Editing and Setup, with a description.'
			},
			{
				text: 'Compact API key and event rows, with a severity filter menu for events on iOS.'
			},
			{
				text: 'Activity Center button on the left of the dashboard toolbar.'
			},
			{
				text: 'Needs Attention tile opens the Attention Center.'
			},
			{
				text: 'Liquid Glass on half-height sheets, dashboard cards and confirmations.'
			}
		],
		removed: [
			{
				text: 'Activities row in More.'
			},
			{
				text: 'Needs Attention button in the dashboard toolbar.'
			}
		],
		fixed: [
			{
				text: 'Push notifications failing to enable on Android.'
			},
			{
				text: 'Container Registries rows tinted in the accent color.'
			},
			{
				text: 'Toasts sliding in from above and their progress ring breaking at the top.'
			},
			{
				text: 'Prune All Agents and image prune ignoring the server prune settings.'
			},
			{
				text: 'Git Repositories not loading.',
				appliesTo: 'v3'
			},
			{
				text: 'Authentication and avatar upload settings not loading or saving.',
				appliesTo: 'v3'
			},
			{
				text: 'Templates, registries, variables and Git Repositories hidden for scoped roles.'
			}
		]
	},
	{
		version: '0.12.0',
		new: [
			{
				text: 'Server support.',
				appliesTo: 'v3'
			},
			{
				text: 'Live upgrade progress and per-agent logs, with Update All and Retry Failed.'
			},
			{
				text: 'Dashboard widgets and Edit Dashboard.',
				appliesTo: 'v3'
			},
			{
				text: 'Live list refresh and environment variable setting locks.',
				appliesTo: 'v3'
			},
			{
				text: 'Show Advanced Features setting.'
			},
			{
				text: 'Password rule and variable container injection settings.',
				appliesTo: 'v3'
			},
			{
				text: 'Required password change prompt after sign-in.'
			}
		],
		changed: [
			{
				text: 'Environments renamed to Agents.'
			},
			{
				text: 'Local server addresses without a scheme use http://.'
			},
			{
				text: 'All Agents and the refreshed dashboard are always on.',
				appliesTo: 'v3'
			},
			{
				text: 'Faster loading and scrolling.'
			},
			{
				text: 'More grouped into Monitor, Resources, Operations and Setup.'
			},
			{
				text: 'Editing and setup screens hidden unless Show Advanced Features is on.'
			},
			{
				text: 'Requires iOS 26.'
			}
		],
		removed: [
			{
				text: 'Arcane v1 server support.'
			},
			{
				text: 'Container rename, GitOps Sync job schedule and Dashboard totals tiles.'
			}
		],
		fixed: [
			{
				text: 'Clear History confirmation hidden behind the Activities sheet.'
			},
			{
				text: 'Project files hanging on large folders and .env locked in GitOps projects.'
			},
			{
				text: 'Agent cards cut off at larger text sizes.'
			},
			{
				text: 'Sign-in dropping proxy tokens in the URL and unreadable certificate errors.'
			},
			{
				text: 'Signing out or switching servers not revoking the session or push.'
			},
			{
				text: 'Stale dashboard, wrong update and risk counts, and missed background changes.'
			},
			{
				text: 'Container stats showing zeros and terminal size mismatches.'
			},
			{
				text: 'Job schedules saving blank intervals and Update All looping or misreporting.'
			},
			{
				text: 'Interrupted deployments leaving their toast and Live Activity open.'
			},
			{
				text: 'An offline agent stalling the app and dropped connections breaking requests.',
				appliesTo: 'v3'
			},
			{
				text: 'Volume browsing without manage permission and hidden server error messages.'
			},
			{
				text: 'Backup actions, file saves and subfolders failing.',
				appliesTo: 'v3'
			},
			{
				text: 'Editing network options breaking compact compose files.'
			},
			{
				text: 'Selected agent, pins and running deployments carrying over to another server.'
			},
			{
				text: 'Expired sessions failing silently instead of showing an error.'
			},
			{
				text: 'Container edits running twice and deleted containers staying open.'
			},
			{
				text: 'Saved sign-ins reverting after iCloud sync or showing as removed when not.'
			},
			{
				text: 'Invalid swarm ports and build settings saving without an error.'
			},
			{
				text: 'Assorted visual, scrolling and tap target issues.'
			}
		]
	},
	{
		version: '0.11.0',
		new: [
			{
				text: 'Git Repositories and other customize lists have a create button when empty.'
			},
			{
				text: 'On Android, connection profiles back up to your Google account and saved sign-ins can go to Google Password Manager.'
			},
			{
				text: 'Alternate app icons on Android, under Appearance > App Icon.'
			},
			{
				text: 'Push notifications on Android.'
			},
			{
				text: 'Home Screen and Lock Screen widgets on iOS: Status, Environments, and Updates & Vulnerabilities.'
			},
			{
				text: 'Live Activities on iOS for deploys, redeploys, image pulls, and container updates.'
			}
		],
		changed: [
			{
				text: 'Dashboard attention items and container tiles open filtered lists.'
			},
			{
				text: 'Switching the terminal shell reconnects with the new shell.'
			},
			{
				text: 'Hashes and digests show on one line, shortened in the middle.'
			},
			{
				text: 'Resource list headers show a total when a list has more than one section.'
			},
			{
				text: 'Android dropdowns, overflow menus and share buttons use Material icons.'
			},
			{
				text: 'Android single-choice menus mark the selection with a check.'
			},
			{
				text: 'Android Save buttons appear only with unsaved changes.'
			},
			{
				text: 'Project Files shows Save only with unsaved changes.'
			},
			{
				text: 'Session Timeout shows its unit.'
			},
			{
				text: 'Events show readable types and environment names.'
			},
			{
				text: 'Jobs describe cron schedules in words.'
			},
			{
				text: 'Container stats charts show units on their axes.'
			},
			{
				text: 'Container processes use readable column labels.'
			},
			{
				text: 'stderr log lines are labelled STDERR unless they carry an error level.'
			},
			{
				text: 'Images toolbar Container Registries button uses a registry icon.'
			},
			{
				text: 'Searching More shows only matching destinations.'
			},
			{
				text: 'Run Updater asks for confirmation.'
			},
			{
				text: 'Updater run durations are rounded.'
			},
			{
				text: 'Confirmation dialogs drop the repeated question.'
			},
			{
				text: 'Volume and backup dates use your locale format.'
			},
			{
				text: 'Restart policies show readable names.'
			},
			{
				text: 'Choice fields show readable labels.'
			},
			{
				text: 'Smoother scrolling in long lists, live charts, logs, and terminals.'
			},
			{
				text: 'Live usage charts slide continuously instead of jumping with each sample.'
			},
			{
				text: 'Long-pressing a log line opens Copy Line in an action sheet.'
			},
			{
				text: 'Swarm stack compose and .env files, and new config data, are edited as plain monospaced text.'
			},
			{
				text: 'Disconnecting a container keeps its network open; deleting a network closes it once the delete succeeds.'
			},
			{
				text: 'Custom environment colors on iOS open a compact color-well sheet.'
			},
			{
				text: 'Project deploy, redeploy, pull, and build progress shows in its log sheet, or as a progress toast while the sheet is hidden.'
			},
			{
				text: 'Image pull progress shows as a progress toast.'
			},
			{
				text: 'Volume workspace files open in a plain text editor without syntax highlighting.'
			},
			{
				text: 'Android dialogs use Material 3 styling and your wallpaper colors.'
			}
		],
		removed: [
			{
				text: 'Done button on Android Container Inspect.'
			},
			{
				text: 'Liquid Glass app icons on Android.'
			},
			{
				text: 'Add file or folder from the compose and env editors.'
			},
			{
				text: 'Filler captions in project files and Appearance settings.'
			},
			{
				text: 'Container Rename, which Arcane servers do not support.'
			}
		],
		fixed: [
			{
				text: 'Pull to refresh on the dashboard leaving the Updates count and Busiest Containers stale.'
			},
			{
				text: 'Dashboard Updates count disagreeing with the Updates list.'
			},
			{
				text: "Dashboard container counts including Arcane's hidden internal container."
			},
			{
				text: 'Adding a passkey or confirming with a passkey on Android cancelling as soon as the browser opened.'
			},
			{
				text: 'Passkey and SSO sign-in silently doing nothing when another sign-in window is already open.'
			},
			{
				text: 'Report an Issue opening the old iOS repository.'
			},
			{
				text: 'Default environment colors showing as Custom.'
			},
			{
				text: 'Variable rows tinted with the accent color.'
			},
			{
				text: 'Swarm service images showing an ellipsis instead of the name and tag.'
			},
			{
				text: 'Swarm task status messages shown as errors.'
			},
			{
				text: 'Docker swarm details at the start of every service log line.'
			},
			{
				text: 'Android Save buttons covering form fields.'
			},
			{
				text: 'Back in the Android volume file browser leaving the browser instead of going up a folder.'
			},
			{
				text: 'Android filter buttons not showing when a filter is active.'
			},
			{
				text: 'Networks with no driver showing null.'
			},
			{
				text: 'Empty states suggesting a search when none is active.'
			},
			{
				text: 'Environment color pickers reading as Accent color to VoiceOver and TalkBack.'
			},
			{
				text: 'Zero sizes and rates showing Zero KB.'
			},
			{
				text: 'Backups showing raw status and storage values.'
			},
			{
				text: 'Image history marking filesystem layers as metadata-only.'
			},
			{
				text: 'Security trend chart showing raw dates.'
			},
			{
				text: 'Unknown vulnerability severity showing a question mark.'
			},
			{
				text: 'Log status bar repeating Waiting for Output.'
			},
			{
				text: 'Dashboard all-environments caption showing with a single environment.'
			},
			{
				text: 'Activity Center count ignoring the active filter.'
			},
			{
				text: 'Saving new or edited project files.'
			},
			{
				text: 'Creating networks.'
			},
			{
				text: 'Stopping or killing a container, or stopping a project, no longer leaves its detail screen.'
			},
			{
				text: 'Closing a finished deploy no longer leaves the project.'
			},
			{
				text: 'Deleting webhooks, OIDC role mappings, and other items no longer shows a decoding error.'
			},
			{
				text: 'Typing quickly in form fields no longer drops or reorders characters.'
			},
			{
				text: 'Numeric settings above 100 keep their values.'
			},
			{
				text: 'Volume backup lists refresh after creating or deleting a backup.'
			},
			{
				text: 'Severity bars stay inside their card.'
			},
			{
				text: 'Attestation statements display their contents.'
			},
			{
				text: 'Image names refresh after tags change.'
			},
			{
				text: 'Vulnerability scans wait for results before reporting completion.'
			},
			{
				text: 'Browse Files on volumes opens the file workspace on servers without the legacy browser.'
			},
			{
				text: 'Empty files in volume workspaces open in the editor.'
			},
			{
				text: 'Topology from a network focuses on that network.'
			},
			{
				text: 'Searches and filters with no matches show No Results.'
			},
			{
				text: 'Disabled toolbar buttons appear dimmed.'
			},
			{
				text: 'Container status refreshes after starting or stopping.'
			},
			{
				text: 'Environment cards show the image update count.'
			},
			{
				text: 'Variable sync status shows environment names.'
			},
			{
				text: 'Empty-state buttons no longer overlap.'
			},
			{
				text: 'Save buttons no longer cover the last form row.'
			},
			{
				text: 'Compose editor cards respond to taps anywhere on the card.'
			},
			{
				text: 'Toasts appear over the Project Files sheet.'
			},
			{
				text: 'New project files open with a back button.'
			},
			{
				text: 'Tab bar items read their names to VoiceOver.'
			},
			{
				text: 'Counts use singular nouns for one item.'
			},
			{
				text: 'Toasts always show their glass background on iOS.'
			},
			{
				text: 'The Android app icon and themed icon use the Arcane logo.'
			},
			{
				text: 'On Android, long lists no longer load every page on their own before you scroll.'
			},
			{
				text: 'Creating a project works again on current Arcane servers.'
			},
			{
				text: 'Android follows a dark mode switch right away instead of after a restart.'
			},
			{
				text: 'Findings by severity on the Security screen shows every severity instead of only Medium.'
			},
			{
				text: 'Tab switchers on Security, image, container, Swarm stack and service, and template preview screens blend into the navigation bar on iOS.'
			},
			{
				text: 'Connection Profiles opens inside Account instead of as a separate sheet, so Preferences and Passkeys open where expected afterward.'
			},
			{
				text: 'Shared log files and saved volume files are fully written before they are shared or uploaded.'
			}
		]
	},
	{
		version: '0.10.2',
		new: [
			{
				text: 'Docker Swarm services, stacks, nodes, tasks, configs, secrets, and cluster setup.'
			},
			{
				text: 'Kill, pause, processes, and auto-update toggle for containers.'
			},
			{
				text: 'Live CPU and memory on running container rows, with CPU and memory sorting.'
			},
			{
				text: 'Refreshed Dashboard in Preview Features, with live usage graphs, busiest containers, customizable tiles, an inventory row for every host, and a guided introduction.',
				badge: 'preview'
			},
			{
				text: 'Start All, Start Stopped, and Stop All containers.'
			},
			{
				text: 'Rename volumes.'
			},
			{
				text: 'Connect and disconnect containers from networks.'
			},
			{
				text: 'Project tags with filtering.'
			},
			{
				text: 'Edit Git repositories and GitOps syncs.'
			},
			{
				text: 'Push notifications combine into one summary per environment and type, written with Apple Intelligence when available.'
			}
		],
		changed: [
			{
				text: 'Success and error toasts for every container, image, volume, network, project, and settings action.'
			},
			{
				text: 'With Activity Toasts set to All, every server activity gets a toast and a Live Activity, including work that finishes before it is seen running.'
			},
			{
				text: 'Loading screens and sections show the Arcane logo drawing itself in place of a spinner.'
			},
			{
				text: 'Refreshed list rows across the app with icon tiles; image references lead with the image name and show the tag as a chip.'
			},
			{
				text: 'New icons for Projects and Images.'
			},
			{
				text: 'Choose how many environments stream live dashboard stats in App Settings.'
			},
			{
				text: 'Deployment pill and activity toasts show progress around their edge instead of a spinner; a finished deployment sweeps the border and shows a checkmark without a separate toast.'
			},
			{
				text: 'Faster loading across all environments, with each environment appearing as soon as it responds.'
			},
			{
				text: 'Smoother Dashboard, logs, lists, activities, network topology, compose editor, and compose options.'
			},
			{
				text: 'Faster app launch, with the profile picture shown without re-downloading.'
			},
			{
				text: 'Log lines copy from a long-press menu.'
			}
		],
		fixed: [
			{
				text: 'Data is never shown from an outdated cache.'
			},
			{
				text: 'Lists keep their loaded pages and scroll position after returning from a detail screen.'
			},
			{
				text: 'Last log lines appear without waiting for new output.'
			},
			{
				text: 'Dashboard no longer reloads on every return from Control Center or a detail screen.'
			},
			{
				text: 'Webhook enable and disable.'
			},
			{
				text: 'Confirmation dialogs are no longer see-through inside sheets.'
			},
			{
				text: 'Repeated push notifications replace the earlier copy instead of stacking or inflating the count.'
			},
			{
				text: 'Adding a Git repository.'
			},
			{
				text: 'Activities update live on Arcane 2.16 and later.'
			}
		]
	},
	{
		version: '0.10.1',
		new: [
			{
				text: 'Native environment details with animated horizontal connections, session metrics, and certificate status.'
			},
			{
				text: 'Account Preferences for the icon catalog, saved to your Arcane account.'
			}
		],
		changed: [
			{
				text: 'Detail tabs center within the available width and scroll without inset edge bars.'
			},
			{
				text: 'All Environments updates use a searchable resource list with environment labels and filters.'
			},
			{
				text: 'Updates sheet opens at half height and expands with a native drag gesture.'
			},
			{
				text: 'All Environments resource pages use the standard resource views, sections, menus, and actions.',
				badge: 'preview'
			},
			{
				text: 'Resource sorting and filters have their own toolbar button.'
			},
			{
				text: 'Toolbar buttons share one group, with the add button on its own.'
			},
			{
				text: 'Preview release notes appear in an outlined Preview card.'
			},
			{
				text: 'Dashboard greets you by first name in place of its title and date.'
			},
			{
				text: 'Purple is the default accent color.'
			},
			{
				text: "Environment details hold the environment's settings in tabs matching the web; Timeouts, Activity History, and Builds moved under Server Settings."
			},
			{
				text: "What's New sits under Preview Features, Edit Tabs moved into Appearance, and Connection Profiles moved to Account."
			},
			{
				text: 'Redesigned launch animation that follows the accent color.'
			}
		],
		removed: [
			{
				text: 'Support bundle in Settings.'
			},
			{
				text: 'Server Info in App Settings.'
			},
			{
				text: 'Share Arcane and the About section; its links moved to Support.'
			},
			{
				text: "Environment Settings from More; settings live on each environment's details page."
			}
		],
		fixed: [
			{
				text: 'Updates uses the standard resource menu for sorting, filters, and All Environments actions.'
			},
			{
				text: 'Resource pages prune only their resource across all enabled environments with a concise confirmation.'
			},
			{
				text: 'All Environments resource lists retain row swipe actions.'
			},
			{
				text: "All Environments row, bulk, and detail actions target each resource's own environment."
			},
			{
				text: 'Prune and other destructive menu actions show red icons.'
			},
			{
				text: 'Resource filter sheets expand to full height.'
			},
			{
				text: 'Native GitOps sync details with status, repository, schedule, and backup details.'
			},
			{
				text: 'Creating a GitOps sync sends the compose path and auto sync setting.'
			},
			{
				text: 'Container registry rows and dashboard environment counts use standard text colors.'
			},
			{
				text: 'Dashboard environment cards no longer overlap while scrolling in.'
			},
			{
				text: 'Unused-resource pruning uses the correct API requests and response types.'
			},
			{
				text: 'Image pruning offers Dangling and All Unused choices across all enabled environments.'
			},
			{
				text: 'Resource details omit the environment label from the navigation header.'
			},
			{
				text: 'System pruning omits environment lists and confirms the selected cleanup across all enabled environments.'
			}
		]
	},
	{
		version: '0.10.0',
		new: [
			{
				text: 'Blueprint alternate app icon.'
			},
			{
				text: 'View and manage resources across all environments in one place, with environment filters and a guided introduction.',
				badge: 'preview'
			},
			{
				text: 'Native Compose editor for projects and templates in Preview Features.',
				badge: 'preview'
			}
		],
		changed: [
			{
				text: 'Updated SwiftUI and Arcane SDK integration for iOS 18 through iOS 27.'
			},
			{
				text: 'Preview badges identify experimental features in release notes.'
			}
		],
		fixed: [
			{
				text: 'Live logs preserve proxy sessions and close connections when cancelled.'
			},
			{
				text: 'Profile images use the current display resolution.'
			},
			{
				text: 'Proxy authentication failures show specific error messages.'
			},
			{
				text: 'Image update results appear correctly in All Environments.'
			},
			{
				text: 'All Environments actions use concise confirmation prompts and compact toast feedback; Compose drafts use standard confirmations.'
			},
			{
				text: 'Destructive menu icons match their red action labels.'
			},
			{
				text: 'Saved resource tabs stay visible through launch and refresh.'
			},
			{
				text: 'Dashboard toolbar buttons remain directly accessible.'
			}
		]
	},
	{
		version: '0.9.1',
		new: [
			{
				text: 'Security overview with patch priority, risk trend, exposure, and priority findings.'
			}
		],
		changed: [
			{
				text: 'Security findings and image patch actions share the redesigned security view.'
			},
			{
				text: 'Risk score and trend share a switchable card with an animated score.'
			},
			{
				text: "Security overview and findings use the app's detail tabs."
			}
		],
		fixed: [
			{
				text: 'Deployment updates avoid duplicate activity toasts and Live Activities.'
			},
			{
				text: 'Activity toasts retain completion during transitions and show unmeasured progress.'
			},
			{
				text: 'Activity progress distinguishes measured percentages from unmeasured work.'
			},
			{
				text: 'Activity detail Back buttons use the selected app accent color.'
			},
			{
				text: 'Activity status updates stay live in lists and details.'
			},
			{
				text: 'Navigation bar controls use the selected app accent color.'
			},
			{
				text: 'Sign-in and background responses stay with their active server and account.'
			},
			{
				text: 'Project deletion preserves files when removal is disabled.'
			},
			{
				text: 'Large resource numbers display without crashes.'
			},
			{
				text: 'Activity history keeps loaded entries through live updates and retries failed environments.'
			},
			{
				text: 'Resource lists follow server pagination limits and retry failed pages.'
			},
			{
				text: 'Refreshes discard invalidated requests and cached responses.'
			},
			{
				text: 'Widget links and Shortcuts open containers and projects beyond the first page.'
			},
			{
				text: 'Container details show images, labels, and mounts.'
			},
			{
				text: 'Live logs follow wrapped output to the bottom.'
			},
			{
				text: 'Security findings load the next page without repeating earlier results.'
			},
			{
				text: 'Dashboard live stats connect on cold launch.'
			},
			{
				text: 'Dashboard environment switcher uses the app accent color.'
			}
		]
	},
	{
		version: '0.9.0',
		new: [
			{
				text: 'Bulk container updates from multi-select.'
			},
			{
				text: 'Container log downloads with share.'
			},
			{
				text: 'Vulnerability CSV export with fix-available filter.'
			},
			{
				text: 'Volume S3 backup discovery with remote instance badges.'
			},
			{
				text: 'Network creation with optional subnet, gateway, and IP range.'
			},
			{
				text: 'Telegram topic destinations with chat:topic syntax.'
			},
			{
				text: 'Hidden container visibility toggle with label filtering.'
			},
			{
				text: 'Live Activities for automated and system work when All Activities is selected.'
			},
			{
				text: 'Update option in the container long-press menu when an update is available.'
			}
		],
		changed: [
			{
				text: 'Updated navigation with a native tab bar, compact environment switching, and streamlined resource detail layouts.'
			},
			{
				text: 'Accent color uses a native menu picker.'
			}
		],
		fixed: [
			{
				text: 'Attention Center items open without delay.'
			},
			{
				text: 'Federated credentials empty state matches other lists.'
			},
			{
				text: 'Vulnerability report loads summary, filters, and findings together.'
			},
			{
				text: 'Accent menu shows each color correctly.'
			},
			{
				text: 'Push toggle recovers from already-registered devices.'
			},
			{
				text: 'Push errors show readable text.'
			}
		]
	},
	{
		version: '0.8.3',
		new: [
			{
				text: 'Colored Compose tags with links beneath them in the project header.'
			},
			{
				text: 'Five new alternate app icons.'
			},
			{
				text: 'Container creation, editing, image commits, and Compose generation.'
			},
			{
				text: 'Volume file editing, transfers, and conflict review.'
			},
			{
				text: 'Volume and system backup policies, recovery, and S3 destinations.'
			},
			{
				text: 'Image tagging, export, and vulnerability patching.'
			},
			{
				text: 'Federated credential management.'
			}
		],
		changed: [
			{
				text: 'Project status and creation date aligned beside the project name.'
			},
			{
				text: 'Resource lists and details use consistent native sections and controls.'
			},
			{
				text: 'Sidebar navigation uses an iPad split view and an iPhone navigation sheet.'
			},
			{
				text: 'Container and image rows show clear update-status badges.'
			},
			{
				text: 'Smoother button feedback, filter selection, and resource-count transitions.'
			},
			{
				text: 'Image patching uses a tools icon with separate toolbar controls.'
			},
			{
				text: 'Backup history uses toolbar actions and separate backup settings.'
			},
			{
				text: 'Standalone image builds removed from mobile navigation.'
			},
			{
				text: 'Accent color menu shows colored dots and labels.'
			},
			{
				text: 'App icon previews use native display resolutions.'
			},
			{
				text: 'Clearer gray grid backgrounds for app icons.'
			},
			{
				text: 'Templates use the same collapsible search layout as resource pages.'
			}
		],
		fixed: [
			{
				text: 'Template filters scroll with the list without overlapping the navigation header.'
			},
			{
				text: 'Image update badges account for every image tag.'
			},
			{
				text: "Backup failures display the server's error message."
			},
			{
				text: 'Volume backup deletion uses the correct backup route.'
			},
			{
				text: 'Template rows keep their icons and text aligned.'
			},
			{
				text: 'Dashboard counts refresh after prune, updates, and pull-to-refresh.'
			},
			{
				text: 'Dashboard rings track live stats without judder.'
			},
			{
				text: 'Dashboard attention badge refreshes when returning to the tab.'
			},
			{
				text: 'Attention Center badge no longer flickers during loads.'
			},
			{
				text: 'Smoother scrolling across dashboards, resource lists, logs, and terminal output.'
			}
		]
	},
	{
		version: '0.8.2',
		new: [
			{
				text: 'Support bundles with actionable redacted diagnostics.'
			},
			{
				text: 'iCloud Keychain connection profiles with included password sign-ins.'
			},
			{
				text: 'Attention Center toolbar button with an expanding summary; hold it to open the full center.'
			},
			{
				text: 'Activity Center button no longer badges failed activities.'
			},
			{
				text: 'Activity Center and System Prune are separate toolbar buttons.'
			},
			{
				text: 'Environment cards open details on tap and show their actions on long press.'
			},
			{
				text: 'Environment cards show icon counts beside the name and full-width CPU, memory, and disk rings; the active environment is marked by its outline.'
			},
			{
				text: 'Update All is a two-tap icon button that expands into a confirm step and starts the run immediately.'
			},
			{
				text: 'Update All progress shows environments as a left-to-right pipeline with floating bubbles and filling connectors.'
			},
			{
				text: 'Staggered card entrances, sweeping ring gauges, and scroll-edge fades on the dashboard.'
			}
		],
		changed: [
			{
				text: 'Connection profiles manage server details and saved sign-ins together.'
			},
			{
				text: 'Saved iCloud sign-ins are offered after sign-out.'
			},
			{
				text: 'Tab bar compacts on downward scrolling and expands on upward scrolling.'
			},
			{
				text: 'Reorganized App Settings with compact single-line rows.'
			},
			{
				text: 'Compact detail tabs and log layout with inline stream controls.'
			},
			{
				text: 'Removed log search from the viewer.'
			},
			{
				text: 'Log expansion and options use separate navigation-bar buttons.'
			},
			{
				text: 'Dashboard environment cards show Arcane and Docker API versions.'
			},
			{
				text: 'Dashboard redesign with frosted Liquid Glass cards that follow the system Liquid Glass appearance, compact rings, and a large title.'
			},
			{
				text: 'Update All and Run Updater use centered native sheets.'
			}
		],
		fixed: [
			{
				text: 'Authentication settings save with one-year session timeouts.'
			},
			{
				text: 'Destructive action icons consistently use red styling.'
			},
			{
				text: 'Live log following stays pinned to new output.'
			},
			{
				text: 'All Activities banners include running work.'
			},
			{
				text: 'Activity and update counts clear without relaunching.'
			},
			{
				text: 'Cleaner login controls with a properly spaced keyboard dismissal.'
			},
			{
				text: 'Disabled local password authentication is hidden from sign-in.'
			},
			{
				text: 'Tab bar stays compact during bottom-edge bounce.'
			}
		]
	},
	{
		version: '0.8.1',
		new: [
			{
				text: 'Potential secrets are blurred in container and image environment-variable views.'
			},
			{
				text: 'Detailed API key management with assigned users, partial keys, editing, rotation, and deletion.'
			},
			{
				text: 'Environment Settings includes an independent environment dropdown.'
			}
		],
		changed: [
			{
				text: 'Environment-wide updates keep every environment in a progress cycle with loading rings and animated result symbols.'
			},
			{
				text: 'Dashboard explains the four-environment limit for live system metrics.'
			},
			{
				text: 'Environment settings identify the selected environment and follow Arcane web configuration groups.'
			},
			{
				text: 'Trivy network settings list available Docker networks in a menu.'
			},
			{
				text: 'Environment Settings detail pages omit repeated environment banners.'
			},
			{
				text: 'User avatar settings live under Users and apply to the manager.'
			},
			{
				text: 'Editable settings use a shared floating save control with a contextual tinted revert action.'
			},
			{
				text: "Feature-focused What's New presentation with access to previous releases."
			},
			{
				text: "What's New uses compact category sections and toolbar actions."
			},
			{
				text: 'Animated bottom-tab selection with a sliding accent indicator.'
			},
			{
				text: 'Selectable straight, parabolic, and teleport dock indicator motion.'
			},
			{
				text: 'Adaptive log viewer with full-screen reading and configurable line wrapping.'
			}
		],
		fixed: [
			{
				text: 'Dashboard activity badges remain fully visible in the navigation toolbar.'
			},
			{
				text: 'Dashboard update and volume counts remain visible during pull-to-refresh.'
			},
			{
				text: "Login keyboard and What's New wait for the launch animation to finish."
			},
			{
				text: 'Masked environment-variable rows match other row heights.'
			},
			{
				text: 'Environment update backgrounds no longer show a gradient edge.'
			},
			{
				text: 'API key details use native grouped sections with readable metadata and one copy action.'
			},
			{
				text: 'Prune age filters appear only for Older Than modes.'
			},
			{
				text: 'Settings action controls morph smoothly without vertical movement.'
			},
			{
				text: 'Settings revert actions use white symbols on subtly tinted glass.'
			},
			{
				text: 'Revert controls fade before merging into the save action.'
			},
			{
				text: 'Bottom-tab icons and selection indicators stay centered in the floating bar.'
			},
			{
				text: 'Resource rows clear their selection highlight after returning from details.'
			},
			{
				text: 'Custom accent colors apply consistently across app surfaces.'
			},
			{
				text: 'Consistent accent and destructive colors for navigation toolbar actions.'
			},
			{
				text: 'Unit test suite compatibility with Swift 6 actor isolation.'
			}
		]
	},
	{
		version: '0.8.0',
		new: [
			{
				text: 'Activity Center button on the Dashboard in tab-bar navigation mode.'
			},
			{
				text: 'Optional accent-colored Arcane logo animation with a zoom transition on app launch.'
			},
			{
				text: 'Techy alternate app icon.'
			}
		],
		changed: [
			{
				text: 'Consistent dashboard-style cards, chips, and section headers across screens.'
			},
			{
				text: 'Image updates and layer history use dashboard card layout.'
			},
			{
				text: 'Image detail overview and attestations use dashboard card layout.'
			},
			{
				text: 'Volume, network, job, container detail, Swarm, and template screens use dashboard card layout.'
			},
			{
				text: 'User, registry, webhook, and template lists render as cards.'
			},
			{
				text: 'Shared card and list surfaces extracted to reusable vocabulary for future screens.'
			},
			{
				text: 'Deployment and client lifecycle helpers factored for maintainability.'
			}
		],
		fixed: [
			{
				text: 'Settings menu rows show navigation chevrons.'
			},
			{
				text: 'Healthy service status badge shows green instead of grey.'
			},
			{
				text: 'Swipe-back gesture animates correctly on pushed pages.'
			},
			{
				text: 'Card rows no longer stay highlighted after returning from a detail page.'
			},
			{
				text: 'Detail pages add breathing room below the navigation bar.'
			},
			{
				text: 'Loading lists no longer animate rows from the top-left.'
			},
			{
				text: 'Image identity values wrap instead of truncating on the detail page.'
			},
			{
				text: 'Severity filters on image vulnerabilities are color-coded tappable chips.'
			},
			{
				text: 'External links safely unwrap URLs.'
			},
			{
				text: 'App-icon preview uses design token radius.'
			},
			{
				text: 'Counts and IDs render without locale formatting.'
			}
		]
	},
	{
		version: '0.7.0',
		new: [
			{
				text: 'Reliable passkey sign-in and multi-factor authentication.'
			},
			{
				text: 'Notification provider configuration with native controls and floating save actions.'
			},
			{
				text: 'Configurable project deploy options.'
			},
			{
				text: 'Repository names for container registries.'
			},
			{
				text: 'Image layer history.'
			}
		],
		changed: [
			{
				text: 'Removed Arcane Assistant.'
			},
			{
				text: 'Native controls across forms, actions, and modal sheets.'
			},
			{
				text: 'Arcane wordmark and Activity Center access in sidebar navigation.'
			},
			{
				text: 'Dashboard uses a flat layout with compact environment rows, smooth well-spaced gauges, grouped sections, and separate prune controls.'
			},
			{
				text: 'Dashboard is the destination for all environments.'
			},
			{
				text: 'Sidebar navigation, resource details, and page actions match Arcane’s consolidated layout.'
			},
			{
				text: 'Project services and logs share one workspace.'
			}
		],
		fixed: [
			{
				text: 'Home Screen widgets retain data after the device locks.'
			},
			{
				text: 'Activity notifications appear for remote environment updates.'
			},
			{
				text: 'Dashboard environments load independently with accurate update and vulnerability counts.'
			},
			{
				text: 'Detail content stays clear of the floating tab bar.'
			},
			{
				text: 'Tab bar Settings hides pinned pages and opens every available destination.'
			},
			{
				text: 'Page tab bars scroll without truncating labels.'
			},
			{
				text: 'Sidebar buttons and switches respond reliably.'
			},
			{
				text: 'Project compose and custom files open on current Arcane servers.'
			}
		]
	},
	{
		version: '0.6.1',
		new: [
			{
				text: 'Resource section headers show loaded and total item counts.'
			}
		],
		changed: [
			{
				text: 'OIDC role mappings and Git repositories move behind management buttons in Roles and GitOps.'
			}
		],
		fixed: [
			{
				text: 'Project and image operation logs match Docker output, wrap cleanly, and reconnect reliably.'
			},
			{
				text: 'Image uploads report the server result correctly.'
			},
			{
				text: 'Reliable OIDC sign-in when identity providers repeat callbacks.'
			},
			{
				text: 'Resource lists and pickers load every available item.'
			},
			{
				text: 'Hardened sessions, widgets, remote images, and server-provided data.'
			}
		]
	},
	{
		version: '0.6.0',
		new: [
			{
				text: 'Global variable management with secret and environment scoping.'
			},
			{
				text: 'Configurable activity start toasts for user or system activity.'
			}
		],
		changed: [
			{
				text: 'Floating profile and App Settings buttons in sidebar navigation.'
			},
			{
				text: 'Activities is accessed from the dashboard instead of navigation menus.'
			},
			{
				text: 'Grouped Activity Center summaries for related operations.'
			},
			{
				text: 'Event severity summaries, server-side filters, and permission-aware deletion.'
			},
			{
				text: 'Template search, source filtering, metadata, and remote downloads.'
			},
			{
				text: 'Navigation visibility based on server-provided permissions.'
			},
			{
				text: 'Updates opens directly to environment update cards.'
			},
			{
				text: 'Activity progress toasts open the app-wide Activity Center sheet when tapped.'
			},
			{
				text: 'Widgets use solid black system-style backgrounds.'
			},
			{
				text: 'Dashboard overview identifies counts across all enabled environments.'
			},
			{
				text: 'Batched log line streaming and unanimated terminal scrolling.'
			},
			{
				text: 'Cached Activity Center grouping for smoother list rendering.'
			},
			{
				text: 'Debounced search filtering across resource lists.'
			},
			{
				text: 'Hero zoom navigation transitions for resource cards and details.'
			},
			{
				text: 'Rich context menus and swipe actions for jobs, variables, events, and updates.'
			},
			{
				text: 'Long-press preview cards render custom container and project icons.'
			},
			{
				text: 'Navigation toolbar actions render as separate buttons.'
			}
		],
		fixed: [
			{
				text: 'Network topology renders as an interactive network-to-container diagram.'
			},
			{
				text: 'Multiple dashboard performance and reliability improvements.'
			},
			{
				text: 'System prune reports background activity progress correctly.'
			},
			{
				text: 'Bottom overlays sit at the safe-area edge in sidebar navigation.'
			},
			{
				text: 'Port mappings replace invalid host addresses with the wildcard address.'
			},
			{
				text: 'Activity toast selections stay aligned beside their setting.'
			},
			{
				text: 'Activity toasts use compact text with live progress.'
			},
			{
				text: 'Widgets use live Docker totals and online state across all enabled environments.'
			},
			{
				text: 'Toasts align with the bottom safe area inside sheets.'
			},
			{
				text: 'Image update actions support consumers resolved by name.'
			},
			{
				text: 'Widget refreshes keep environment work within the extension budget.'
			},
			{
				text: 'Delete confirmations avoid unnecessary app-wide overlay work.'
			},
			{
				text: 'Context menu previews safely retain app environment dependencies.'
			},
			{
				text: 'Container registry previews show current status and URL.'
			}
		]
	},
	{
		version: '0.5.4',
		changed: [
			{
				text: 'Version details moved below the Danger Zone in App Settings.'
			},
			{
				text: 'Bounded terminal and event history during long-running sessions.'
			}
		],
		fixed: [
			{
				text: 'Assistant uses safe context limits.'
			},
			{
				text: 'Assistant stays hidden on unsupported devices.'
			},
			{
				text: 'Dashboard update counts stay in sync after image scans and tab changes.'
			},
			{
				text: 'Reliable live activity updates across environments.'
			},
			{
				text: 'Reliable sign-out when the server is unavailable.'
			},
			{
				text: 'Reliable log and statistics reconnection after reopening views.'
			},
			{
				text: 'Correct terminal output when text and control sequences span network frames.'
			},
			{
				text: 'Isolated cached data for servers that share a hostname.'
			}
		]
	},
	{
		version: '0.5.3',
		new: [
			{
				text: 'Optional sidebar navigation mode.'
			}
		]
	},
	{
		version: '0.5.2',
		new: [
			{
				text: 'Redesigned Updates page with one-tap and per-container updates.'
			},
			{
				text: 'Container updates show progress in the pill and Live Activities.'
			}
		],
		changed: [
			{
				text: 'Terminal-style redesign for the operation log.'
			}
		],
		fixed: [
			{
				text: 'Ports showing thousands separators (9,000 → 9000).'
			},
			{
				text: 'Needs Attention and the Updates tile counted updates differently.'
			}
		]
	},
	{
		version: '0.5.1',
		changed: [
			{
				text: 'Removed the incorrect Add Environment dialog from the dashboard.'
			}
		]
	},
	{
		version: '0.5.0',
		new: [
			{
				text: 'Update All is now available from the dashboard.'
			}
		],
		changed: [
			{
				text: 'Bulk actions for containers, images, and volumes.'
			},
			{
				text: 'Logs now support timestamps, copy, share, and clear.'
			},
			{
				text: 'Volume browsing now has breadcrumbs and path jumping.'
			},
			{
				text: 'Events now update live with a pause control.'
			},
			{
				text: 'Pinned containers and projects now show on the dashboard.'
			}
		],
		fixed: [
			{
				text: 'Dashboard pull-to-refresh now reconnects live streams and refreshes data.'
			}
		]
	},
	{
		version: '0.4.1',
		new: [
			{
				text: 'Live Activities: deploys, redeploys, pulls, and builds now show live progress in the Dynamic Island and on the Lock Screen when you leave the app.'
			},
			{
				text: 'A floating progress pill tracks the running operation inside the app — tap it any time to reopen the full log.'
			},
			{
				text: 'Deployments are now synced with the server: if the connection drops mid-operation, the app re-attaches and picks up where the server is, and Cancel stops the operation server-side too.',
				appliesTo: 'v2'
			},
			{
				text: 'Pulling an image from the Images tab now shows real download progress with the same pill and Live Activity treatment.'
			},
			{
				text: 'One-tap setup for the Arcane Community Templates registry.'
			},
			{
				text: 'Your profile picture now syncs from the server — custom avatars and Gravatar (when enabled) — on the Account page and in Settings.'
			}
		],
		changed: [
			{
				text: 'The deploy log sheet can now be swiped away mid-run — the operation keeps going behind the progress pill instead of locking you in.'
			},
			{
				text: 'Sign out moved to the Account page, with a combined Sign Out / Sign Out & Change Server menu.'
			},
			{
				text: 'Clear Cache moved to a Danger Zone at the bottom of App Settings.'
			},
			{
				text: 'The templates button on Projects now opens the template browser directly; registry management moved behind its Settings button.'
			},
			{
				text: "Profile name and email are now read-only for SSO accounts — they're managed by your identity provider."
			},
			{
				text: 'The project Files section now pins only the compose file, .env, and compose override files, with a Browse Files row for everything else — so you can always add new files even when custom files exist.'
			},
			{
				text: 'The project file browser now works more like the Files app: a + button for new files and folders, one flat file list, and folder item counts and file sizes on each row.'
			}
		],
		fixed: [
			{
				text: 'A deployment that failed on the server no longer shows as complete just because the progress stream ended cleanly — the outcome is now confirmed against the server.'
			},
			{
				text: "Fixed getting signed out when launching the app after an update — a widget refresh could invalidate the app's session at the worst moment."
			}
		]
	},
	{
		version: '0.4.0',
		new: [
			{
				text: 'Home and Lock Screen widgets: Status (configurable, with refresh button), Environments, and Updates & Vulnerabilities.'
			},
			{
				text: 'Siri & Shortcuts: open tabs, containers, and projects; restart containers; start/stop projects (with confirmation).'
			},
			{
				text: 'Environment cards show live CPU and memory sparklines with a rolling minute of history.'
			},
			{
				text: 'New Needs Attention card on the dashboard — offline environments, vulnerabilities, stopped containers, updates, expiring keys, and failed activities in one place.'
			},
			{
				text: 'Vulnerability summaries use a proportional severity bar instead of plain numbers.'
			},
			{
				text: 'New Account page in Settings: edit your display name and email, and change your password.'
			}
		],
		changed: [
			{
				text: 'Tapping the current tab again returns to its root page, like the native tab bar.'
			},
			{
				text: "System Prune options start from your server's configured prune defaults."
			},
			{
				text: 'Updater actions now live in the floating tab bar instead of a separate button row.'
			},
			{
				text: 'Environment card stats survive scrolling and use fewer connections.'
			},
			{
				text: "Container Stats matches the app's card styling and loads with skeletons."
			},
			{
				text: 'Empty screens now explain themselves and offer a create action.'
			},
			{
				text: 'Slimmer accent color picker.'
			},
			{
				text: 'Smarter caching: fewer refetches on tab switches, and the disk cache cleans itself up.'
			}
		],
		fixed: [
			{
				text: 'Log tailing no longer drops frames on busy containers.'
			},
			{
				text: 'Container Stats uses much less CPU and battery.'
			},
			{
				text: 'Slow DNS no longer freezes the UI during server setup.'
			},
			{
				text: 'Signing in no longer interrupts live dashboard streams.'
			},
			{
				text: 'Icons load in parallel again in long lists.'
			},
			{
				text: 'Inspect view search no longer lags on large containers.'
			},
			{
				text: 'Confirmation dialog buttons no longer balloon with long titles.'
			},
			{
				text: "Delete dialogs opened from a detail page's bottom bar render full-width instead of squeezed."
			},
			{
				text: 'Signing in to a URL that serves a webpage (proxy portal, wrong port) now explains the problem instead of showing a raw JSON error.'
			},
			{
				text: 'Destructive menu actions now show a red icon to match their red text.'
			},
			{
				text: "Cleaned up overlapping buttons in the log viewer's top bar."
			}
		]
	},
	{
		version: '0.3.2',
		changed: [
			{
				text: 'Cleaned up alot of areas of the UI to more consistient with native iOS styling'
			}
		]
	},
	{
		version: '0.3.1',
		new: [
			{
				text: 'Add New Application Icon Variants'
			},
			{
				text: 'Browse and edit custom project files from project details with a Files-style browser.'
			}
		],
		fixed: [
			{
				text: 'Delete confirmation dialogs now stay clear of the floating bottom bar so action buttons remain tappable.'
			},
			{
				text: 'Activity Center live updates now reconnect after transient stream drops instead of immediately showing a paused warning.'
			}
		]
	},
	{
		version: '0.3.0',
		new: [
			{
				text: 'App Now Supports iOS 18 and up.'
			},
			{
				text: 'Custom Navbar that morphs into resource controls in detail views.'
			},
			{
				text: 'New Uniform Delete confirmation dialog for all actions.'
			},
			{
				text: 'New Toasts for notifying you of completed or failed actions.'
			},
			{
				text: 'Alpha version of Arcane Assistant for helping troubleshoot containers and more.'
			}
		],
		changed: [
			{
				text: 'Redesigned List View Rows to better visual appearance.'
			},
			{
				text: 'Remove the Builds tab from resources since builds are not in the application yet.'
			},
			{
				text: 'Redesigned the Image Details view with less clutter and proper update status display.'
			},
			{
				text: 'Container Health Status displays in the list view.'
			},
			{
				text: 'Overhaul of the project details page.'
			},
			{
				text: 'Redesigned Navbar Tab Switcher on iOS 26.'
			}
		],
		fixed: [
			{
				text: 'Fixed the issue with the iOS Keychain signing users out even when refresh tokens exist.'
			}
		]
	},
	{
		version: '0.2.2',
		new: [
			{
				text: 'Activity Center for Arcane 2.0 shows live and recent work across all environments.'
			},
			{
				text: 'Dashboard now has an Activity Center toolbar button and highlights recent failures.'
			},
			{
				text: "System prune controls now use Arcane's granular prune modes."
			}
		],
		changed: [
			{
				text: 'Updated Status badge design.'
			},
			{
				text: 'Server switching moved into App Settings.'
			},
			{
				text: 'Application version details moved out of About.'
			},
			{
				text: 'Dashboard totals now include polling and standby environments.'
			},
			{
				text: 'RBAC-capable servers now use role pickers in user forms.'
			},
			{
				text: 'Forms now use clearer labels, examples, helper text, and picker controls.'
			},
			{
				text: 'App Settings now separates About links from support actions.'
			}
		],
		fixed: [
			{
				text: 'Updated libarcane-swift to decode null JSON object values correctly.'
			},
			{
				text: 'App Settings cache size now reports persistent disk cache only.'
			},
			{
				text: 'Dashboard keeps the selected environment at the top of the Environments list.'
			},
			{
				text: 'Dashboard resource gauges now show live stats connection errors.'
			},
			{
				text: 'Real devices now handle local-network Arcane server connections more reliably.'
			}
		]
	},
	{
		version: '0.2.1',
		changed: [
			{
				text: 'Server addresses entered without http:// or https:// now default to https://, and the login screen reminds you to include http:// when connecting to a local server.'
			}
		],
		fixed: [
			{
				text: 'You can now sign in to a local, HTTP-only Arcane server on your network — for example http://192.168.1.50:3000. iOS was silently blocking these plain-HTTP connections, so login failed with a generic connection error.'
			},
			{
				text: "Connection problems on the login screen now explain what actually went wrong — can't reach the server, server not found, timed out, or a secure-connection issue — instead of showing a raw system message."
			},
			{
				text: "The Dashboard's Containers and Images tiles showed '—' instead of counts on Arcane 2.0 servers. They now read live per-environment data — the same source the environment cards use — so they populate regardless of server version, and a genuine zero shows as '0' instead of a dash."
			}
		]
	},
	{
		version: '0.2.0',
		new: [
			{
				text: 'First Public Testflight Release!'
			}
		]
	},
	{
		version: '0.1.9',
		changed: [
			{
				text: 'Searching and filtering large resource lists (Containers, Images, Networks, Projects, Volumes) is snappier — results are now computed once when you stop typing or change the sort or filter, instead of re-sorting on every keystroke.'
			},
			{
				text: 'The dashboard now appears as soon as your environment cards are ready instead of waiting on the cross-environment Volumes and Updates totals, which fill in their tiles a moment later.'
			},
			{
				text: 'Resource icons stop loading the moment you scroll past them, so fast scrolling through long lists uses less CPU and data.'
			},
			{
				text: 'Loading skeletons now use a single synchronized shimmer that stays contained to each placeholder — no glow bleed onto neighboring content — and honor the system Reduce Motion setting.'
			},
			{
				text: 'Swarm management is temporarily a placeholder while the screen is reworked. The tab stays in the navigation; the cluster, services, and nodes screens will return in a future update.'
			}
		]
	},
	{
		version: '0.1.8',
		fixed: [
			{
				text: 'Project compose files and env file do not show up when requested.'
			}
		]
	},
	{
		version: '0.1.7',
		new: [
			{
				text: 'New Roles screen for Arcane 2.0 servers: browse built-in roles, create and edit custom roles, and pick permissions from a searchable, grouped picker. Pinnable as a bottom tab or reachable from Settings → Administration.'
			},
			{
				text: 'New OIDC Role Mappings screen for Arcane 2.0 servers: map an SSO claim value to a role and an optional environment scope. Mappings declared via the OIDC_ROLE_MAPPINGS env var are shown read-only with a lock badge.'
			},
			{
				text: "New Edit Role Assignments screen on every user's detail page (Arcane 2.0 servers): see a user's assignments grouped by scope (Global, then per-environment), add new assignments with a role + scope picker, swipe to remove manual assignments. OIDC-sourced assignments are shown but can't be changed from the app."
			},
			{
				text: 'Tabs that only make sense on Arcane 2.0 (Roles, OIDC Role Mappings) are automatically hidden when you connect to an older server, and reappear when you connect to a 2.0 one.'
			}
		],
		changed: [
			{
				text: "Updated to work with Arcane 2.0's new role-based access control while still supporting older servers transparently. Existing admin users keep admin access after the server upgrade (Arcane 2.0 backfills them into the built-in Admin role)."
			},
			{
				text: "Creating or editing a user on Arcane 2.0 servers now manages the admin role through the new role-assignment endpoint behind the scenes. The Administrator toggle still works the same way; for finer control, use the new Edit Role Assignments screen on the user's detail page."
			}
		],
		fixed: [
			{
				text: 'Permission picker now expands one resource group at a time instead of opening every group together.'
			},
			{
				text: 'Permission picker search field is now the standard iOS search bar at the top of the screen instead of a custom field inside the form.'
			}
		]
	},
	{
		version: '0.1.6',
		changed: [
			{
				text: 'Removed the Apprise section from Notifications. Apprise support has been dropped in Arcane 2.0.'
			},
			{
				text: 'Admin badge in the Users list is now a solid indigo capsule with white text — better contrast and a less alarming color than the previous orange-on-orange.'
			},
			{
				text: 'Tapping a row in any resource list (Containers, Images, Networks, Volumes, Projects) — or an environment card on the Dashboard — now zooms into the detail view instead of pushing flat from the right.'
			},
			{
				text: "Resource lists now show shimmering skeleton rows on first load instead of a centered 'Loading…' spinner, and the Dashboard's first-load skeleton has the same subtle shimmer."
			},
			{
				text: "Paginated lists (Images, Networks, Volumes, Projects) auto-load the next page as you scroll, with a skeleton row in place while the next page fetches, instead of requiring you to tap 'Load More'."
			},
			{
				text: 'Search results in long lists settle 200 ms after you stop typing instead of re-filtering on every keystroke.'
			},
			{
				text: 'Resource lists animate row reflow when you change the sort order or apply a filter.'
			},
			{
				text: 'Empty states for all five resource lists now offer a primary action — Create for Networks/Volumes/Projects, Pull Image for Images, Refresh for Containers — instead of a dead end.'
			},
			{
				text: 'Container detail tabs (Overview, Stats, Logs) slide between sections instead of snapping.'
			},
			{
				text: "The status dot on a running container's detail screen pulses subtly so it's clear the container is live."
			},
			{
				text: 'Start, Stop, Restart, and Redeploy buttons cross-fade smoothly into the in-flight spinner while an action runs.'
			},
			{
				text: 'Dashboard counts and the CPU/Memory/Disk gauges on environment cards now roll between values instead of popping.'
			},
			{
				text: "Dashboard, Container, Project, and Environment detail screens now use iOS 26's soft scroll-edge effect so the toolbar fades naturally into the scrolling content."
			},
			{
				text: "Logs view: the Live/Paused button icon morphs between states, pausing shows a floating 'N new' pill at the bottom that resumes live tailing and jumps to the latest line, and new log lines fade in gently instead of popping."
			},
			{
				text: 'The Arcane logo on the login screen bounces in with a spring on appear instead of just popping into place.'
			},
			{
				text: 'Tab swap hint banner fades out smoothly when dismissed or when you discover the long-press feature, instead of popping.'
			},
			{
				text: 'Dashboard tiles and mini-metric cards now read out as a single VoiceOver element with the metric name and value combined, instead of as a stack of separate icons and numbers.'
			},
			{
				text: 'Action toolbar button labels now scale with the system Text Size setting.'
			},
			{
				text: 'All new motion respects the system Reduce Motion accessibility setting.'
			}
		]
	},
	{
		version: '0.1.5',
		new: [
			{
				text: "Redesigned login screen with a refined hero, glass-effect form card, and a persistent 'Try the demo' card that's always available — no need to wipe your server config to spin up a demo."
			}
		],
		changed: [
			{
				text: 'Login screen and demo banner now use your selected accent color from Settings.'
			},
			{
				text: 'Starting a demo now hides the rest of the login form so the spinner is the focus.'
			},
			{
				text: 'Removed the redundant Cancel button from the Change Server flow.'
			},
			{
				text: "Removed the 'Welcome back' subtitle on the login screen for a cleaner hero."
			}
		],
		fixed: [
			{
				text: "'End' button in the demo banner now sends you back to the login screen immediately instead of waiting on background cleanup."
			},
			{
				text: 'Server URL, Username, and Password placeholders no longer pick up URL-style link coloring.'
			},
			{
				text: "'End' button color now matches your selected accent color instead of the system default."
			},
			{
				text: 'Appearance settings swatch selection is now derived from the stored accent color, so the checkmark always matches the actual color the app is using.'
			},
			{
				text: 'Tab bar labels for long titles (Container Registries, Template Registries, Git Repositories, System Settings, Authentication) now use compact names so they no longer wrap or clip.'
			}
		]
	},
	{
		version: '0.1.4',
		fixed: [
			{
				text: 'Fix an issue where the ImageList logic was not parsed correctly'
			}
		]
	},
	{
		version: '0.1.3',
		new: [
			{
				text: "New cross-environment Updates screen: per-environment summary cards with totals, per-image update rows, and a 'Recheck all images' action for each environment."
			}
		],
		changed: [
			{
				text: 'Refactored the app to use the shared Arcane Swift SDK directly for API models and services, improving consistency with the backend.'
			}
		]
	},
	{
		version: '0.1.2',
		new: [
			{
				text: 'Dashboard now shows an Updates tile with the total count of pending image updates across all environments. Tap to jump into the Updates tab.'
			},
			{
				text: 'New floating Liquid Glass action bar on Project, Container, Environment, and Updates detail screens — primary actions (Stop, Restart, Redeploy, etc.) live in circular glass buttons above the tab bar.'
			}
		],
		changed: [
			{
				text: 'Dashboard now loads environment cards lazily as you scroll and shows at most 50 environments at a time, with a link to view the full list.'
			},
			{
				text: 'Replaced the Environments overview tile with the new Updates tile — the per-environment cards below already convey online/total counts.'
			},
			{
				text: 'Container detail tabs are now Overview, Stats, and Logs (replacing the Inspect tab). Inspect moved to a toolbar button; Terminal also lives in the toolbar when the container is running.'
			}
		],
		fixed: [
			{
				text: 'Error messages now show human-readable text instead of raw API responses or schema URLs'
			},
			{
				text: 'Error banners wrap to multiple lines so long messages are fully readable'
			},
			{
				text: 'Validation errors point to the specific field that needs attention'
			},
			{
				text: 'Fixed a security issue where a malicious or compromised server could degrade or crash the app by returning an excessive number of environments.'
			},
			{
				text: 'Fixed a security issue where a malicious or compromised server could crash the app at launch by returning duplicate keys in the public OIDC settings response.'
			}
		]
	},
	{
		version: '0.1.1',
		new: [
			{
				text: 'Redesigned dashboard with per-environment summary cards showing live CPU, memory, disk, and container/image counts'
			},
			{
				text: 'Long-press an environment card to set it as the active context or jump into system details'
			},
			{
				text: 'Volume totals now aggregate across all environments on the dashboard'
			},
			{
				text: 'Skeleton loading state on first dashboard load'
			}
		],
		changed: [
			{
				text: 'Overall Design fixes between iOS 18 and iOS 26'
			}
		],
		fixed: [
			{
				text: 'Fixed a security issue where crafted icon URLs could leak authentication headers to external servers.'
			}
		]
	},
	{
		version: '0.1.0',
		new: [
			{
				text: 'Initial Arcane Mobile Beta release'
			},
			{
				text: 'Customizable bottom tab bar — long-press any tab to swap'
			},
			{
				text: 'Pin containers, projects, and resources to keep them at the top'
			},
			{
				text: 'Archived projects collapse into their own section'
			},
			{
				text: 'Redesigned Updater Status and Updater History screens'
			},
			{
				text: 'Redesigned Events list with severity filtering'
			},
			{
				text: 'Ports grouped by container'
			},
			{
				text: 'Show More pagination on Events and Updater History'
			},
			{
				text: 'Reset to defaults from the tab customization sheet'
			}
		],
		changed: [
			{
				text: 'Reorganized navigation to match the web app (Management / Resources / Swarm / Administration)'
			},
			{
				text: 'Tab customization sheet now uses a tile grid and opens to full height'
			},
			{
				text: 'Smoother scrolling on the dashboard, container stats, and tab picker'
			},
			{
				text: 'Removed OIDC sign-in from the login screen'
			},
			{
				text: 'Removed Build Workspace (build settings still available to admins)'
			}
		],
		fixed: [
			{
				text: 'Container and project icons no longer crop wider artwork'
			},
			{
				text: 'Events sort newest-first'
			},
			{
				text: 'GitOps icon now renders'
			},
			{
				text: 'Reduced memory use on long image lists'
			}
		]
	}
];

export const releaseNoteCategories = [
	{ key: 'new', title: 'New', systemImage: 'sparkles', tint: 'mint' },
	{ key: 'changed', title: 'Changed', systemImage: 'paintbrush.fill', tint: 'blue' },
	{ key: 'removed', title: 'Removed', systemImage: 'minus.circle.fill', tint: 'gray' },
	{ key: 'fixed', title: 'Fixed', systemImage: 'ladybug.fill', tint: 'red' }
] as const;
