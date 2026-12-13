<!--
  A menu icon: a 24×24 outline drawn in the link's colour (AppShell sizes an svg in a navigation link to 1.25em).
  Decorative: the link's text names it, so it is hidden from assistive technology.
-->
<script lang="ts" module>
    /** The icons, by the screen (SystemsScreen) or the catalogue's own page (map) they stand before. */
    const paths = {
        me: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
        map: 'M6 6h.01M18 6h.01M12 18h.01M8 7.5l3 8.5M16 7.5l-3 8.5M8.5 6h7M4 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
        import: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
        due: 'M4 5h16v15H4ZM4 9h16M8 3v4M16 3v4M8 14l2.5 2.5L16 11',
        questions: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01',
        stores: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
        exposed:
            'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9M12 3c-2.5 2.6-3.8 5.6-3.8 9s1.3 6.4 3.8 9',
        openings: 'M4 4h16v16H4ZM4 10h16M4 16h16M10 4v6M14 10v6M10 16v4M14 13h6',
        impact: 'M12 3 2 20h20ZM12 9v5M12 17h.01',
        retention: 'M5 4h14v4H5ZM6 8v12h12V8M10 12h4',
        roadmap: 'M3 5h8M6 12h10M9 19h12M3 3v4M11 3v4M6 10v4M16 10v4M9 17v4M21 17v4',
        reviewDue: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 8v4l2.5 2.5M4 4l2 2M20 4l-2 2',
        activity: 'M3 12h4l3-8 4 16 3-8h4',
        reports: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7M9 8h3',
        ReviewsScreen: 'M9 4h6v3H9ZM7 5H5v16h14V5h-2M8.5 12l2 2 4-4M8.5 17h7',
        calendar: 'M4 6h16v14H4ZM4 10h16M8 3v5M16 3v5M8 14h2M14 14h2M8 17h2',
        SystemsScreen: 'M3 4h18v6H3ZM3 14h18v6H3ZM7 7h.01M7 17h.01',
        ComponentsScreen: 'M12 3 20 7.5v9L12 21l-8-4.5v-9ZM4 7.5 12 12l8-4.5M12 12v9',
        // a system's box with its parts inside
        SubsystemsScreen: 'M3 3h18v18H3ZM6 6h5v5H6ZM13 6h5v5h-5ZM6 13h12v5H6Z',
        FrameworksScreen: 'M12 3 21 8l-9 5-9-5ZM3 12.5l9 5 9-5M3 17l9 5 9-5',
        AccountsScreen: 'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21c0-4 3.6-7 8-7s8 3 8 7',
        CertificatesScreen: 'M8 9a4 4 0 1 0 8 0 4 4 0 1 0-8 0M9.5 12.2 8 21l4-2 4 2-1.5-8.8',
        MaintenanceWindowsScreen: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 8v4l3 2M19 3l2 2M5 3 3 5',
        BackupsScreen:
            'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 7v5c0 1.7 3.6 3 8 3M20 7v3M4 12v5c0 1.7 3.6 3 8 3M17 14v6M14 17l3 3 3-3',
        HostsScreen: 'M7 7h10v10H7ZM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
        SitesScreen:
            'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11ZM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
        SiteConnectionsScreen:
            'M3 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 6h5a3 3 0 0 1 3 3v6a3 3 0 0 0 3 3',
        // a device: a box with a small screen and a sensor's waves (D-62)
        DevicesScreen: 'M5 9h10v11H5ZM7.5 12h5v3h-5ZM18 7a4 4 0 0 1 0 6M20.5 4.5a7.5 7.5 0 0 1 0 11',
        NetworkDevicesScreen: 'M3 7h18v6H3ZM7 10h.01M11 10h.01M15 10h2M6 13v4M18 13v4M4 17h16',
        SegmentsScreen: 'M3 4h7v7H3ZM14 4h7v7h-7ZM3 15h7v5H3ZM14 15h7v5h-7ZM10 7.5h4M6.5 11v4M17.5 11v4',
        WirelessNetworksScreen: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
        ClientNetworksScreen: 'M4 5h16v10H4ZM9 19h6M12 15v4M9.5 10a2.5 2.5 0 1 1 5 0v0M8.5 10h7',
        IdentityProvidersScreen:
            'M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6ZM10 11a2 2 0 1 0 4 0 2 2 0 1 0-4 0M9 16c.5-1.5 1.6-2.3 3-2.3s2.5.8 3 2.3',
        SignInsScreen: 'M10 17l5-5-5-5M15 12H3M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4',
        RegimesScreen: 'M6 3h9l4 4v14H6ZM15 3v4h4M9 12h7M9 16h7M9 8h3',
        TeamsScreen:
            'M9 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 20c0-3.3 2.7-5.5 6-5.5h6c3.3 0 6 2.2 6 5.5M4 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
        PeopleScreen: 'M9 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6',
        VendorsScreen: 'M4 21V5l8-2v18M12 9h8v12M3 21h18M7.5 8h1M7.5 12h1M7.5 16h1M15.5 13h1M15.5 17h1',
    } as const;

    export type IconName = keyof typeof paths;
</script>

<script lang="ts">
    const { name }: { name: IconName } = $props();
</script>

<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
>
    <path d={paths[name]} />
</svg>
