<script lang="ts">
    // The design system's root (light and compact: Atlas's look) with the catalogues (the app's, the model's, then the
    // components'), then the app; with the login's tokens when the app signs in (D-78).
    import type { TokenProvider } from '@clorat/tarol-client';
    import { en as designEn, ThemeRoot } from '@clorat/tarol-design';
    import App from './App.svelte';
    import { appEn } from './lib/messages';
    import { en as modelEn } from './lib/tarol/messages';

    const { tokens }: { tokens?: TokenProvider | undefined } = $props();
</script>

<ThemeRoot theme="light" density="compact" locale="en" messages={[appEn, modelEn, designEn]}>
    <App {tokens} />
</ThemeRoot>
