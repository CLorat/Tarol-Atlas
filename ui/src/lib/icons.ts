/**
 * The menu's pictures: 24×24 outlines. A screen names its picture in the model (`icon
 * "site"`, Tarol-Language D-60), the app's own pages by these keys (overview, due, …).
 */
const paths = {
    overview: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    landscape: 'M3 5h18v4H3zM3 10.5h4l2 2-2 2H3zM10 10.5h4l2 2-2 2h-4l2-2zM17 10.5h4v4h-4l2-2zM3 16h18v4H3z',
    'business-domain': 'M3 9l9-5 9 5zM5 10h4v9H5zM15 10h4v9h-4zM3 20h18v1H3z',
    'business-area': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    process: 'M3 7h6l3 5-3 5H3l3-5zM12 7h6l3 5-3 5h-6l3-5z',
    'interested-party':
        'M12 12a3 3 0 1 0 0-6 3 3 0 1 0 0 6M7 20c0-2.8 2.2-5 5-5s5 2.2 5 5M2.5 9.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17.5 9.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M2 17c0-1.7 1.1-3 2.5-3M22 17c0-1.7-1.1-3-2.5-3',
    requirement: 'M8 4h8v3H8zM6 5.5H4V21h16V5.5h-2M8 11h8M8 15h8M8 19h5',
    // a book (a regime's rules) and a list of codes (its clauses)
    regime: 'M4 5c2.5-1.3 5.5-1.3 8 0v15c-2.5-1.3-5.5-1.3-8 0zM12 5c2.5-1.3 5.5-1.3 8 0v15c-2.5-1.3-5.5-1.3-8 0',
    clause: 'M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11',
    scope: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 11.5v1',
    statement: 'M6 3h9l4 4v14H6zM15 3v4h4M9 11h7M9 14h7M9 17h4',
    due: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2',
    policy: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM9 12l2 2 4-4',
    // a target, a calendar with a check, two speech bubbles
    objective:
        'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
    'management-review': 'M4 6h16v14H4zM4 10h16M8 4v4M16 4v4M9 15l2 2 4-4',
    communication: 'M3 5h12v8H8l-3 3v-3H3zM15 9h6v8h-2v3l-3-3h-4v-2',
    role: 'M4 6h16v13H4zM9 6V4h6v2M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 17c.5-1.7 2.1-2.5 4-2.5s3.5.8 4 2.5',
    organisation: 'M4 21V5l8-2v18M12 9h8v12M3 21h18M7.5 8h1M7.5 12h1M7.5 16h1M15.5 13h1M15.5 17h1',
    site: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11ZM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    team: 'M9 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 20c0-3.3 2.7-5.5 6-5.5h6c3.3 0 6 2.2 6 5.5M4 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    // a floor plan (spaces), a link from a process to what it needs, tags (categories) and a stack of shapes (types)
    space: 'M3 4h18v16H3zM3 12h9M12 4v16M12 9h9',
    'space-need': 'M3 9h6l2 3-2 3H3l2-3zM14 7h7v10h-7zM11 12h3',
    'space-type-need': 'M3 9h6l2 3-2 3H3l2-3zM14 7h3v4h-3zM18 7h3v4h-3zM14 13h7v4h-7zM11 12h3',
    'site-category': 'M3 12V4h8l10 10-8 8zM7.5 7.5v.01',
    // a cog (a technical system), a process arrow before a box (what processes need of systems), a shield, four shapes
    'technical-system':
        'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
    'system-type': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7',
    'system-need': 'M3 9h6l2 3-2 3H3l2-3zM13 6h8v9h-8zM15 18h4M17 15v3',
    protection: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8 10h8M8 14h8M12 7v11',
    'space-type': 'M4 4h7v7H4zM16.5 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M13 20l3.5-6 3.5 6zM4 14h7v6H4z',
    // D-27: a sensor with its waves (a device), a window with code (an application), a database cylinder (a data store),
    // two boxes joined by a line (an interface), a tag on a stack of pages (a data category)
    device: 'M9 9h6v10H9zM12 19v2M7 6.5a7 7 0 0 1 10 0M5 4a10 10 0 0 1 14 0',
    application: 'M3 5h18v14H3zM3 9h18M9 13l-2 2 2 2M15 13l2 2-2 2',
    'data-store':
        'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
    interface: 'M3 8h6v8H3zM15 8h6v8h-6zM9 12h6M12 10.5l1.5 1.5-1.5 1.5',
    'data-category': 'M6 3h9l4 4v14H6zM15 3v4h4M9 13l3-3h4v4l-3 3z',
    host: 'M4 4h16v6H4zM4 14h16v6H4zM7 7h.01M7 17h.01M11 7h6M11 17h6',
    'operating-system': 'M3 4h18v13H3zM8 21h8M12 17v4M7 9l3 2.5L7 14M12 14h4',
    framework: 'M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5',
    equipment: 'M4 4h16v5H4zM4 11h16v5H4zM7 6.5h.01M7 13.5h.01M10 18v3M14 18v3M8 21h8',
    // D-95: three hosts on one line (a segment), nested boxes (zones of trust)
    segment: 'M2 12h20M5 12V7M12 12V7M19 12V7M3 4h4v3H3zM10 4h4v3h-4zM17 4h4v3h-4zM12 12v5M9 17h6v3H9z',
    'network-zone': 'M3 3h18v18H3zM7 7h10v10H7zM11 11h2v2h-2z',
    // D-96: two boxes joined by a cable (a link), a box with three below it (a topology)
    'network-link': 'M3 9h5v6H3zM16 9h5v6h-5zM8 12c3 0 5-3 8 0',
    // D-102: a globe above a box (a WAN link)
    wan: 'M12 2a6 6 0 1 0 0 12 6 6 0 1 0 0-12M6 8h12M12 2c2 1.8 2 10.2 0 12M12 2c-2 1.8-2 10.2 0 12M12 14v3M6 17h12v5H6z',
    // D-101: a padlock on a line between two boxes (a VPN)
    vpn: 'M2 14h4v5H2zM18 14h4v5h-4zM6 16.5h3M15 16.5h3M9 13h6v7H9zM10 13v-2.5a2 2 0 0 1 4 0V13',
    // D-100: a brick wall with a gap (a firewall rule)
    'firewall-rule': 'M3 5h18v14H3zM3 9.5h18M3 14h18M8 5v4.5M16 5v4.5M12 9.5V14M8 14v5M16 14v5',
    // D-99: two zones with an arrow between them (the network plan)
    'network-plan': 'M2 5h7v14H2zM15 5h7v14h-7zM9 12h6M12.5 9.5L15 12l-2.5 2.5',
    // three boxes wired pin to pin (the graph views, D-103)
    diagram: 'M2 4h7v6H2zM15 9h7v6h-7zM2 15h7v6H2zM9 7h3v5h3M9 18h3v-5',
    topology: 'M9 3h6v4H9zM12 7v4M4 11h16M4 11v3M12 11v3M20 11v3M2 14h4v4H2zM10 14h4v4h-4zM18 14h4v4h-4z',
    // D-43: a delivery truck (a vendor), a page with a signature line (a contract), a truck among shapes (a vendor kind)
    vendor: 'M2 6h11v10H2zM13 9h4l4 4v3h-8zM6 18a2 2 0 1 0 0-.01M17 18a2 2 0 1 0 0-.01',
    contract: 'M6 3h9l4 4v14H6zM15 3v4h4M9 10h7M9 13h7M9 18c1-1.5 2-1.5 3 0s2 1.5 3 0',
    'vendor-kind': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 14h5v4h-5zM18 15.5h2.5v2.5H18',
    // D-146: an arrow down into a tray
    import: 'M12 3v11M8 10l4 4 4-4M4 15v5h16v-5',
    // D-47: two boxes with arrows between them (an item and its GLPI item), a turning arrow with a clock hand (a sync run)
    glpi: 'M3 6h7v12H3zM14 6h7v12h-7zM10 10h4M12.5 8.5L14 10l-1.5 1.5M14 14h-4M11.5 12.5L10 14l1.5 1.5',
    'glpi-run': 'M12 3a9 9 0 1 0 9 9M21 3v6h-6M12 7v5l3 2',
} as const;

export type IconName = keyof typeof paths;

/** Whether the app has a picture by that name; a screen's icon from the model is a plain string. */
export function isIconName(name: string): name is IconName {
    return Object.hasOwn(paths, name);
}

/** The picture's outline. */
export function iconPath(name: IconName): string {
    return paths[name];
}
