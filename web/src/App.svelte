<script lang="ts">
  import { onMount } from "svelte";
  import ConsolePanel from "./components/ConsolePanel.svelte";
  import DialogHost from "./components/dialogs/DialogHost.svelte";
  import DropZone from "./components/DropZone.svelte";
  import EnvironmentsView from "./components/EnvironmentsView.svelte";
  import FolderView from "./components/FolderView.svelte";
  import GrpcRequestView from "./components/grpc/GrpcRequestView.svelte";
  import { grpcPrimary } from "./lib/grpc.svelte";
  import Notices from "./components/Notices.svelte";
  import RequestView from "./components/request/RequestView.svelte";
  import RunnerView from "./components/RunnerView.svelte";
  import Sidebar from "./components/Sidebar.svelte";
  import SignedOut from "./components/SignedOut.svelte";
  import TabStrip from "./components/TabStrip.svelte";
  import TopBar from "./components/TopBar.svelte";
  import Welcome from "./components/Welcome.svelte";
  import { whenSignedOut } from "./lib/api";
  import { consoleView, failedCount, toggleConsole } from "./lib/console.svelte";
  import { startDesktop } from "./lib/desktop.svelte";
  import { altDigit, closeKey, isMac, keyLabel, matches, typing } from "./lib/keys";
  import {
    activeTab,
    cancelSend,
    catchUp,
    closeTab,
    cycleTab,
    dialogs,
    flushSession,
    isDirty,
    loadWorkspace,
    newRequest,
    openDialog,
    prefs,
    redoLast,
    reopenClosedTab,
    runNoticeAction,
    save,
    selectTab,
    send,
    setTheme,
    signals,
    store,
    tabs,
    undoLast,
    viewport,
    ws,
  } from "./lib/store.svelte";

  whenSignedOut(() => (ws.signedOut = true));

  const tab = $derived(activeTab());
  let narrow = $state(false);
  let resizing = $state(false);

  onMount(() => {
    setTheme(prefs.theme);
    void loadWorkspace();
    void startDesktop();
    const media = matchMedia("(max-width: 900px)");
    const update = () => (narrow = viewport.overlay = media.matches);
    update();
    // On a phone the sidebar covers the page, so start with it closed.
    if (narrow) prefs.sidebarOpen = false;
    media.addEventListener("change", update);
    // Files change underneath the UI (an editor, git checkout); catch up
    // whenever the window comes back.
    const onFocus = () => {
      if (ws.ready) void catchUp();
    };
    window.addEventListener("focus", onFocus);
    // Unsaved drafts are kept for the next visit; warn only if they did not
    // fit, or about edited environments, which are not kept.
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const kept = flushSession();
      const lost = tabs.list.some((tab) => (!kept || tab.kind === "environments") && isDirty(tab));
      if (lost) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      media.removeEventListener("change", update);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  });

  $effect(() => {
    store("layout", prefs.layout);
    store("sidebarOpen", prefs.sidebarOpen);
    store("sidebarWidth", prefs.sidebarWidth);
    store("split", prefs.split);
  });

  /** Closes a tab from the keyboard, with what its focused field holds. */
  function closeByKey(id: string): void {
    // Some fields write to the draft only when left, as a click on the tab's
    // close button does.
    const field = document.activeElement;
    const typed = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement;
    if (typed) field.blur();
    closeTab(id);
    // The dialog that asks about unsaved changes gives the focus back to it.
    if (typed) field.focus();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (!ws.ready) return;
    const current = activeTab();
    if (matches(event, "mod+w")) {
      const does = closeKey({
        repeat: event.repeat,
        tab: current !== undefined,
        dialog: dialogs.current !== null,
      });
      if (does.take) event.preventDefault();
      if (does.close && current) closeByKey(current.id);
      return;
    }
    if (dialogs.current) return;
    const handle = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (matches(event, "mod+enter")) {
      if (current?.kind === "request" && current.draft.kind === "grpc")
        handle(() => void grpcPrimary(current));
      else if (current?.kind === "request") handle(() => void send(current));
    } else if (matches(event, "escape") && current?.kind === "request" && current.sending) {
      if (!event.defaultPrevented) handle(() => void cancelSend(current));
    } else if (matches(event, "mod+s")) {
      handle(() => void save(current));
    } else if (matches(event, "mod+k") || matches(event, "mod+p")) {
      handle(() => openDialog({ kind: "palette" }));
    } else if (matches(event, "alt+n")) {
      handle(() => newRequest());
    } else if (matches(event, "alt+w")) {
      if (current) handle(() => closeByKey(current.id));
    } else if (matches(event, "alt+shift+t") || matches(event, "mod+shift+t")) {
      handle(() => void reopenClosedTab());
    } else if (matches(event, "alt+a")) {
      handle(() => openDialog({ kind: "tabs" }));
    } else if (matches(event, "alt+]")) {
      handle(() => cycleTab(1));
    } else if (matches(event, "alt+[")) {
      handle(() => cycleTab(-1));
    } else if (matches(event, "alt+l")) {
      handle(() => signals.focusUrl++);
    } else if (matches(event, "alt+e")) {
      handle(() => signals.focusEnvironment++);
    } else if (matches(event, "alt+c")) {
      if (current?.kind === "request") handle(() => openDialog({ kind: "code", tab: current }));
    } else if (matches(event, "alt+i")) {
      handle(() => openDialog({ kind: "import", folder: "" }));
    } else if (matches(event, "mod+b")) {
      handle(() => (prefs.sidebarOpen = !prefs.sidebarOpen));
    } else if (altDigit(event) !== null) {
      const target = tabs.list[(altDigit(event) ?? 1) - 1];
      if (target) handle(() => selectTab(target.id));
    } else if (matches(event, "mod+j")) {
      handle(() => toggleConsole());
    } else if (matches(event, "mod+z") && !typing(event)) {
      // Undoes what a notice offers to undo, such as a delete, or else
      // the latest rename or move.
      event.preventDefault();
      if (!runNoticeAction()) void undoLast();
    } else if (
      (matches(event, "mod+shift+z") || (!isMac && matches(event, "mod+y"))) &&
      !typing(event)
    ) {
      event.preventDefault();
      void redoLast();
    } else if (event.key === "?" && !typing(event)) {
      handle(() => openDialog({ kind: "shortcuts" }));
    } else if (event.key === "/" && !typing(event)) {
      handle(() => {
        prefs.sidebarOpen = true;
        signals.focusFilter++;
      });
    }
  }

  function startResize(event: PointerEvent): void {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    resizing = true;
    const move = (e: PointerEvent) => {
      prefs.sidebarWidth = Math.round(Math.min(520, Math.max(200, e.clientX)));
    };
    const up = () => {
      resizing = false;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  }

  function resizeWithKeys(event: KeyboardEvent): void {
    if (event.key === "ArrowLeft") prefs.sidebarWidth = Math.max(200, prefs.sidebarWidth - 16);
    else if (event.key === "ArrowRight")
      prefs.sidebarWidth = Math.min(520, prefs.sidebarWidth + 16);
  }

  const failures = $derived(failedCount());

  const requestCount = $derived.by(() => {
    const count = (nodes: typeof ws.tree): number =>
      nodes.reduce((sum, n) => sum + (n.kind === "folder" ? count(n.children) : 1), 0);
    return count(ws.tree);
  });
</script>

<svelte:window onkeydown={onKeydown} />

{#if ws.signedOut}
  <SignedOut />
{:else if !ws.ready}
  <div class="boot" aria-busy="true">
    {#if ws.failure}
      <div class="empty">
        <h2>Not connected</h2>
        <p>{ws.failure}</p>
        <button class="btn" onclick={() => void loadWorkspace()}>Try again</button>
      </div>
    {:else}
      <svg class="boot-mark" viewBox="4 6 40 36" width="52" height="47" aria-label="Getman">
        <path
          d="M32.42 12.33L27.82 16.93A10 10 0 1 0 27.82 31.07L31.64 27.25L19.5 27.25L26 20.75L40.83 20.75L42.95 22.87A1.6 1.6 0 0 1 42.95 25.13L32.42 35.67A16.5 16.5 0 1 1 32.42 12.33Z"
        />
      </svg>
    {/if}
  </div>
{:else}
  <div
    class="app"
    class:narrow
    class:no-sidebar={!prefs.sidebarOpen}
    class:resizing
    style:--sidebar-width="{prefs.sidebarWidth}px"
  >
    <TopBar />
    {#if prefs.sidebarOpen}
      <div class="side">
        <Sidebar />
      </div>
      {#if !narrow}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <div
          class="resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the sidebar"
          aria-valuenow={prefs.sidebarWidth}
          aria-valuemin={200}
          aria-valuemax={520}
          tabindex="0"
          onpointerdown={startResize}
          onkeydown={resizeWithKeys}
        ></div>
      {:else}
        <button
          class="scrim"
          aria-label="Close the sidebar"
          onclick={() => (prefs.sidebarOpen = false)}
        ></button>
      {/if}
    {/if}
    <main class="main">
      <TabStrip />
      <div class="view">
        {#if !tab}
          <Welcome />
        {:else if tab.kind === "request" && tab.draft.kind === "grpc"}
          {#key tab.id}
            <GrpcRequestView {tab} />
          {/key}
        {:else if tab.kind === "request"}
          {#key tab.id}
            <RequestView {tab} />
          {/key}
        {:else if tab.kind === "folder"}
          {#key tab.id}
            <FolderView {tab} />
          {/key}
        {:else if tab.kind === "environments"}
          <EnvironmentsView {tab} />
        {:else if tab.kind === "runner"}
          {#key tab.id}
            <RunnerView {tab} />
          {/key}
        {/if}
      </div>
      {#if consoleView.open}
        <ConsolePanel />
      {/if}
    </main>
    <footer class="colophon bitmap">
      <span>Getman {ws.version}</span>
      <span class="sep" aria-hidden="true"></span>
      <span class="root" title={ws.root}>{ws.root}</span>
      <span class="sep" aria-hidden="true"></span>
      <span>{requestCount} requests</span>
      <span class="fill"></span>
      <button
        class="link bitmap"
        class:bad={failures > 0}
        aria-pressed={consoleView.open}
        title="Show or hide the console ({keyLabel('mod+j').join(' ')})"
        onclick={toggleConsole}
      >
        Console{failures > 0 ? ` (${failures} failed)` : ""}
      </button>
      <span class="sep keyhint" aria-hidden="true"></span>
      <button class="link bitmap keyhint" onclick={() => openDialog({ kind: "shortcuts" })}>
        Shortcuts ?
      </button>
    </footer>
  </div>
{/if}

<DialogHost />
<DropZone />
<Notices />

<style>
  .boot {
    display: grid;
    place-items: center;
    height: 100%;
  }

  /* The logo mark, breathing while the workspace loads. */
  .boot-mark {
    fill: var(--primary);
    animation: breathe 1.2s var(--ease) infinite alternate;
  }

  @keyframes breathe {
    from {
      opacity: 0.35;
    }
  }

  .app {
    display: grid;
    grid-template-columns: var(--sidebar-width) 1px minmax(0, 1fr);
    grid-template-rows: var(--bar) minmax(0, 1fr) var(--foot);
    grid-template-areas:
      "top top top"
      "side handle main"
      "foot foot foot";
    height: 100%;
  }

  .app.no-sidebar {
    grid-template-columns: 0 0 minmax(0, 1fr);
  }

  .app.resizing {
    cursor: col-resize;
    user-select: none;
  }

  .side {
    grid-area: side;
    min-width: 0;
    min-height: 0;
    border-right: 1px solid var(--rule);
    background: var(--paper);
  }

  .resizer {
    grid-area: handle;
    position: relative;
    z-index: 2;
    cursor: col-resize;
  }

  .resizer::before {
    content: "";
    position: absolute;
    inset: 0 -4px;
  }

  .resizer:hover::after,
  .resizer:focus-visible::after {
    content: "";
    position: absolute;
    inset: 0 -1px;
    background: var(--accent);
  }

  .main {
    grid-area: main;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-width: 0;
    min-height: 0;
  }

  .view {
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }

  .colophon {
    grid-area: foot;
    display: flex;
    align-items: center;
    gap: var(--s2);
    padding: 0 var(--s3);
    border-top: 1px solid var(--divider);
    color: var(--on-surface-variant);
    font-weight: 400;
    white-space: nowrap;
    overflow: hidden;
  }

  .colophon .root {
    overflow: hidden;
    text-overflow: ellipsis;
    text-transform: none;
  }

  .colophon .sep {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: var(--outline);
    flex: none;
  }

  .colophon .fill {
    flex: 1;
  }

  .link {
    align-self: stretch;
    margin: 0 -6px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--r-xs);
    background: none;
    color: var(--on-surface-variant);
    font-weight: 400;
  }

  .link:hover {
    background: color-mix(in srgb, var(--on-surface) var(--hover), transparent);
    color: var(--on-surface);
  }

  .link[aria-pressed="true"] {
    color: var(--primary);
    font-weight: 500;
  }

  .link.bad {
    color: var(--error);
  }

  .app.narrow {
    grid-template-columns: 0 0 minmax(0, 1fr);
  }

  .app.narrow .side {
    position: fixed;
    z-index: 20;
    top: var(--bar);
    bottom: var(--foot);
    left: 0;
    width: min(320px, 86vw);
  }

  .scrim {
    position: fixed;
    z-index: 19;
    inset: var(--bar) 0 var(--foot);
    border: 0;
    background: color-mix(in srgb, var(--scrim) 32%, transparent);
  }
</style>
