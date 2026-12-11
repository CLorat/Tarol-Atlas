<script lang="ts">
    // The design system's root (light and compact: Atlas's look, ADR-005 §2) with the catalogues (the app's, the model's, then the components'), then the app.
    import { en as designEn, ThemeRoot } from '@clorat/tarol-design';
    import App from './App.svelte';
    import { appEn } from './lib/messages';
    import { en as modelEn } from './lib/tarol/messages';
</script>

<ThemeRoot theme="light" density="compact" locale="en" messages={[appEn, modelEn, designEn]}>
    <App />
</ThemeRoot>
