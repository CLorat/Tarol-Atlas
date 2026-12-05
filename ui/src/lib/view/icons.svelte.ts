// Icons: Lucide names (https://lucide.dev/icons) or image files, as in the prototype. The names the app itself uses are
// bundled; any other name in a model loads the whole Lucide set once, in its own chunk (see docs/port-notes.md: icons).
import {
    Activity,
    AppWindow,
    Archive,
    ArrowLeftRight,
    Box,
    Boxes,
    BrickWall,
    Building,
    Cctv,
    CircleHelp,
    Cloud,
    Cog,
    Container,
    Cpu,
    Database,
    DoorOpen,
    Download,
    Eye,
    EyeOff,
    FileCode,
    FolderGit2,
    FolderOpen,
    Globe,
    Handshake,
    HardDrive,
    Info,
    KeyRound,
    Keyboard,
    Laptop,
    Layers,
    LayoutGrid,
    Lock,
    LogOut,
    Mail,
    MapPin,
    MessagesSquare,
    Monitor,
    Network,
    Package,
    Pencil,
    Printer,
    Radar,
    Radio,
    RefreshCw,
    Router,
    Scale,
    ScanBarcode,
    Search,
    Server,
    Shield,
    ShieldCheck,
    ShieldExclamationPoint,
    SlidersHorizontal,
    Smartphone,
    SquareFunction,
    Tablet,
    TriangleAlert,
    User,
    UserCog,
    Users,
    Wifi,
    Workflow,
    X,
    Zap,
    type IconNode,
} from 'lucide';
import type { ElementKind, Trust } from '../model/types';

export type { IconNode };

/** Default icon per element kind. */
export const KIND_ICON: Record<ElementKind, string> = {
    person: 'user',
    external: 'building',
    system: 'layout-grid',
    service: 'cog',
    webapp: 'app-window',
    database: 'database',
    queue: 'messages-square',
    cache: 'zap',
    storage: 'hard-drive',
    loadbalancer: 'scale',
    gateway: 'door-open',
    firewall: 'brick-wall',
    host: 'server',
    vm: 'monitor',
    cluster: 'boxes',
    namespace: 'package',
    container: 'container',
    function: 'square-function',
    saas: 'cloud',
    fileshare: 'folder-open',
    directory: 'key-round',
    security: 'radar',
    monitoring: 'activity',
    backup: 'archive',
    mail: 'mail',
    proxy: 'arrow-left-right',
    router: 'router',
    switch: 'network',
    vpn: 'lock',
    printer: 'printer',
    scanner: 'scan-barcode',
    device: 'cpu',
    laptop: 'laptop',
    desktop: 'monitor',
    smartphone: 'smartphone',
    tablet: 'tablet',
    camera: 'cctv',
    plc: 'cpu',
    sensor: 'radio',
    'access-point': 'wifi',
};

/** Default icon per zone trust. */
export const TRUST_ICON: Record<Trust, string> = {
    untrusted: 'globe',
    partner: 'handshake',
    low: 'shield',
    medium: 'shield',
    high: 'shield-check',
    restricted: 'lock',
};

const BUILT_IN: Record<string, IconNode> = {
    activity: Activity,
    'app-window': AppWindow,
    archive: Archive,
    'arrow-left-right': ArrowLeftRight,
    box: Box,
    boxes: Boxes,
    'brick-wall': BrickWall,
    building: Building,
    cctv: Cctv,
    'circle-help': CircleHelp,
    cloud: Cloud,
    cog: Cog,
    container: Container,
    cpu: Cpu,
    database: Database,
    'door-open': DoorOpen,
    download: Download,
    eye: Eye,
    'eye-off': EyeOff,
    'file-code': FileCode,
    'folder-git-2': FolderGit2,
    'folder-open': FolderOpen,
    globe: Globe,
    handshake: Handshake,
    'hard-drive': HardDrive,
    info: Info,
    'key-round': KeyRound,
    keyboard: Keyboard,
    laptop: Laptop,
    layers: Layers,
    'layout-grid': LayoutGrid,
    lock: Lock,
    'log-out': LogOut,
    mail: Mail,
    'map-pin': MapPin,
    'messages-square': MessagesSquare,
    pencil: Pencil,
    monitor: Monitor,
    network: Network,
    package: Package,
    printer: Printer,
    radar: Radar,
    radio: Radio,
    'refresh-cw': RefreshCw,
    router: Router,
    scale: Scale,
    'scan-barcode': ScanBarcode,
    search: Search,
    server: Server,
    shield: Shield,
    'shield-check': ShieldCheck,
    'shield-exclamation-point': ShieldExclamationPoint,
    'sliders-horizontal': SlidersHorizontal,
    smartphone: Smartphone,
    'square-function': SquareFunction,
    tablet: Tablet,
    'triangle-alert': TriangleAlert,
    user: User,
    'user-cog': UserCog,
    users: Users,
    wifi: Wifi,
    workflow: Workflow,
    x: X,
    zap: Zap,
};

export const pascal = (s: string): string =>
    s
        .split(/[-_\s]+/)
        .filter(Boolean)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join('');

/** A data URI, a URL or an image file name (the server inlines image files as data URIs). */
export const isImage = (s: string): boolean =>
    /^(data:|https?:|\.{0,2}\/)/.test(s) || /\.(svg|png|jpe?g|gif|webp)$/i.test(s);

/** The whole Lucide set, once a model asked for a name that is not built in. */
const registry = $state<{ all: Record<string, IconNode> | null; loading: boolean }>({ all: null, loading: false });

let requested = false;

/** Starts loading the whole set (once). Called while rendering, so the state changes after it. */
function loadAll(): void {
    if (requested) return;
    requested = true;
    queueMicrotask(() => {
        registry.loading = true;
    });
    void import('./lucide-all')
        .then((m) => {
            registry.all = m.icons;
        })
        .catch(() => {
            registry.loading = false; // offline: the fallback icon stays
            requested = false;
        });
}

/** The icon for a Lucide name (kebab-case or PascalCase), else the fallback's, else a box. Reactive: an icon that has to be
 * loaded first shows the fallback until it is there. */
export function iconNode(name: string | undefined, fallback?: string): IconNode {
    for (const n of [name, fallback]) {
        if (!n || isImage(n)) continue;
        const own = BUILT_IN[n];
        if (own) return own;
        const all = registry.all;
        if (all) {
            const found = all[pascal(n)] ?? all[n];
            if (found) return found;
        } else {
            loadAll();
        }
    }
    return Box;
}
