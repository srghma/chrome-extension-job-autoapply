<script lang="ts">
  import { onMount } from 'svelte';
  import { storageGetParse, storageSet } from './common/storage';
  import { loadAnswers } from './common/answers';
  import { FormAnswersSchema, DjinniStateSchema, type DjinniState } from './common/types';
  import * as v from 'valibot';
  import { RefreshCw, Zap, Play, Pause, Trash2, ExternalLink } from 'lucide-svelte';

  let state = $state({
    indeed_auto_continue: false,
    djinni: {
      queue: [] as DjinniState['queue'],
      isRunning: false,
      status: 'Idle',
      salary: 3000
    },
    answers: {},
    isLoading: true
  });

  onMount(async () => {
    await refreshData();
    state.isLoading = false;
  });

  async function refreshData() {
    state.indeed_auto_continue = await storageGetParse('indeed_auto_continue', v.optional(v.boolean())) ?? false;
    state.djinni = await storageGetParse('djinni_state', v.optional(DjinniStateSchema)) ?? state.djinni;
    state.answers = await storageGetParse('smart_answers', v.optional(FormAnswersSchema)) ?? {};
  }

  async function toggleIndeed() {
    state.indeed_auto_continue = !state.indeed_auto_continue;
    await storageSet('indeed_auto_continue', state.indeed_auto_continue);
  }

  async function syncGist() {
    state.isLoading = true;
    await loadAnswers();
    await refreshData();
    state.isLoading = false;
  }

  async function clearDjinni() {
    state.djinni.queue = [];
    state.djinni.isRunning = false;
    state.djinni.status = 'Idle';
    await storageSet('djinni_state', state.djinni);
  }

  async function toggleDjinni() {
    state.djinni.isRunning = !state.djinni.isRunning;
    await storageSet('djinni_state', state.djinni);
  }
</script>

<main class="w-80 p-4 bg-background text-foreground shadow-xl rounded-lg border border-border">
  <header class="flex items-center justify-between mb-6">
    <div class="flex items-center gap-2">
      <Zap class="w-5 h-5 text-primary fill-primary" />
      <h1 class="text-lg font-bold tracking-tight">SmartApply Pro</h1>
    </div>
    <button 
      onclick={syncGist} 
      disabled={state.isLoading}
      class="p-2 hover:bg-muted rounded-full transition-colors disabled:opacity-50"
      title="Sync with Gist"
    >
      <RefreshCw class="w-4 h-4 {state.isLoading ? 'animate-spin' : ''}" />
    </button>
  </header>

  <div class="space-y-6">
    <!-- Indeed section -->
    <section class="space-y-3">
      <h2 class="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Indeed SmartApply</h2>
      <div class="flex items-center justify-between p-3 bg-muted/30 rounded-lg border border-border">
        <span class="text-sm font-medium">Auto-Continue</span>
        <button 
          onclick={toggleIndeed}
          aria-label={state.indeed_auto_continue ? "Disable Auto-Continue" : "Enable Auto-Continue"}
          class="relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none {state.indeed_auto_continue ? 'bg-primary' : 'bg-muted-foreground/30'}"
        >
          <span class="inline-block h-3 w-3 transform rounded-full bg-white transition-transform {state.indeed_auto_continue ? 'translate-x-6' : 'translate-x-1'}"></span>
        </button>
      </div>
    </section>

    <!-- Djinni section -->
    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Djinni Queue</h2>
        <span class="px-2 py-0.5 bg-primary/10 text-primary text-[10px] rounded-full font-bold">
          {state.djinni.queue.length}
        </span>
      </div>
      
      <div class="space-y-1.5 max-h-40 overflow-y-auto pr-1">
        {#each state.djinni.queue as job (job.url)}
          <div class="flex items-center justify-between p-2.5 bg-muted/40 rounded border border-border">
            <span class="text-[11px] font-medium truncate max-w-[180px]">{job.title}</span>
            <a href={job.url} target="_blank" class="text-muted-foreground hover:text-primary transition-colors">
              <ExternalLink class="w-3 h-3" />
            </a>
          </div>
        {:else}
          <div class="text-center py-6 text-[10px] text-muted-foreground italic border border-dashed rounded bg-muted/5">
            No jobs in queue.
          </div>
        {/each}
      </div>

      <div class="flex gap-2 pt-2">
        <button 
          onclick={toggleDjinni}
          disabled={state.djinni.queue.length === 0}
          class="flex-1 flex items-center justify-center gap-2 h-10 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:shadow-lg hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50"
        >
          {#if state.djinni.isRunning}
            <Pause class="w-4 h-4" /> PAUSE BOT
          {:else}
            <Play class="w-4 h-4" /> START BOT
          {/if}
        </button>
        <button 
          onclick={clearDjinni}
          class="flex items-center justify-center w-10 h-10 rounded-md border border-border text-destructive hover:bg-destructive/10 transition-colors"
        >
          <Trash2 class="w-4 h-4" />
        </button>
      </div>
    </section>

    <footer class="pt-4 mt-2 border-t border-border text-[9px] text-muted-foreground flex justify-between items-center font-medium">
      <span class="flex items-center gap-1.5">
        <span class="w-1.5 h-1.5 rounded-full {state.djinni.isRunning ? 'bg-green-500 animate-pulse' : 'bg-red-500'}"></span>
        {state.djinni.status}
      </span>
      <span>v1.0.0</span>
    </footer>
  </div>
</main>

<style>
  main {
    font-family: ui-sans-serif, system-ui, sans-serif;
  }
</style>
