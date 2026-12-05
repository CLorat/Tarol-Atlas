<script lang="ts">
    // Login first (when the server has an identity provider), then the app. Without a provider the app starts at once.
    import { ThemeRoot } from '@clorat/tarol-design';
    import App from './App.svelte';
    import { startAuth, type AuthState } from './lib/auth';

    let auth = $state.raw<AuthState | null>(null);
    let failure = $state<string | null>(null);

    $effect(() => {
        startAuth().then(
            (s) => {
                auth = s;
            },
            (e: unknown) => {
                failure = e instanceof Error ? e.message : String(e);
            },
        );
    });
</script>

{#if auth?.kind === 'ready'}
    <App {auth} />
{:else}
    <ThemeRoot theme="light">
        <div class="app">
            <div class="center-card">
                {#if failure}
                    <div class="card" role="alert">
                        <h1>Tarol Atlas cannot start</h1>
                        <p>{failure}</p>
                        <button
                            class="primary"
                            onclick={() => {
                                location.reload();
                            }}
                        >
                            Try again
                        </button>
                    </div>
                {:else if auth?.kind === 'login'}
                    <div class="card">
                        <h1>Tarol Atlas</h1>
                        <p>Log in to see the landscape.</p>
                        {#if auth.error}<p class="small muted">The last attempt ended with: {auth.error}</p>{/if}
                        <button class="primary" onclick={auth.login}>Log in</button>
                    </div>
                {:else}
                    <p class="muted" aria-busy="true">Loading…</p>
                {/if}
            </div>
        </div>
    </ThemeRoot>
{/if}
