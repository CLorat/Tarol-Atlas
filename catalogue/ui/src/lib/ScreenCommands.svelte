<!--
  @component
  The model's commands on a page the catalogue draws itself (a computed list, the system page), as ScreenList and
  ScreenDetail offer them on their own pages: on a list read the screen's creating commands as buttons, on a view read its
  changing commands as a menu. Each opens its form (CommandForm) in a Dialog; the caller's roles decide which are offered.
  Needs a ScreenApp. Tarol-Svelte has no such part yet (docs/upstream-suggestions.md, Tarol-Svelte 8).
-->
<script lang="ts">
    import {
        changeActions,
        CommandForm,
        createActions,
        getScreenContext,
        type ScreenActionModel,
    } from '@clorat/tarol-components';
    import { Button, Dialog, getMessages, MenuButton } from '@clorat/tarol-design';

    interface Props {
        /** The read of the page (`systems`, `systemDetails`), as the model's screens name it. */
        read: string;
        /** A view's id: the commands change this record. */
        id?: string | undefined;
        /** The view's values and version, which a change starts from. */
        view?: { readonly value: unknown; readonly version: number | undefined } | undefined;
    }

    const { read, id, view }: Props = $props();
    const t = getMessages();
    const ctx = getScreenContext();
    const screen = ctx.app.screens.find((s) => s.reads.some((r) => r.request === read));
    const model = screen?.reads.find((r) => r.request === read);
    const commands = $derived.by((): ScreenActionModel[] => {
        if (!screen || !model) return [];
        const allowed = ctx.app.actions(screen, ctx.roles);
        return model.kind === 'list' ? createActions(screen, model, allowed) : changeActions(model, allowed);
    });
    let running = $state<ScreenActionModel | undefined>();
    let open = $state(false);
    // the model's label, else the request's words ("describeSystem": "Describe system"), as ScreenDetail names it
    const label = (a: ScreenActionModel): string =>
        ctx.texts[a.label] ??
        a.request.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase());
    const ids = (a: ScreenActionModel): Record<string, string> => {
        // the path value naming the aggregate, else the only one (as ScreenDetail finds it)
        const params = Object.entries(ctx.api.shapes.changes[a.request]?.params ?? {});
        const param = (params.find(([, p]) => p.id === a.aggregate) ??
            (params.length === 1 ? params[0] : undefined))?.[0];
        return param && id !== undefined ? { [param]: id } : {};
    };
    // the view as plain values: CommandForm (0.1.0-preview.16) copies them with structuredClone, which refuses the Svelte
    // proxy a query keeps its value in (upstream-suggestions, Tarol-Svelte 9)
    const current = (): Readonly<Record<string, unknown>> | undefined =>
        $state.snapshot(view?.value) as Readonly<Record<string, unknown>> | undefined;
    const start = (request: string): void => {
        running = commands.find((a) => a.request === request);
        open = running !== undefined;
    };
</script>

{#if commands.length > 0}
    <div class="commands">
        {#if model?.kind === 'list'}
            {#each commands as a (a.request)}
                <Button
                    onclick={() => {
                        start(a.request);
                    }}
                >
                    {label(a)}
                </Button>
            {/each}
        {:else}
            <MenuButton items={commands.map((a) => ({ id: a.request, label: label(a) }))} onselect={start}>
                {t('ui.actions')}
            </MenuButton>
        {/if}
    </div>
{/if}
{#if running}
    {@const a = running}
    <Dialog bind:open title={label(a)}>
        {#if open}
            <CommandForm
                command={a.request}
                ids={ids(a)}
                from={view ? current : undefined}
                version={view ? () => view.version : undefined}
                onsuccess={(created) => {
                    open = false;
                    const to = created?.id ? ctx.href(a.aggregate, created.id) : undefined;
                    if (to) ctx.go(to);
                }}
            >
                {#snippet actions()}
                    <Button
                        variant="secondary"
                        onclick={() => {
                            open = false;
                        }}
                    >
                        {t('ui.cancel')}
                    </Button>
                {/snippet}
            </CommandForm>
        {/if}
    </Dialog>
{/if}

<style>
    .commands {
        display: flex;
        justify-content: end;
        gap: var(--t-space-2);
        margin-bottom: var(--t-space-2);
    }
</style>
