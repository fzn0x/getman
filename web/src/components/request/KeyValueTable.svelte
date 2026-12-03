<script lang="ts">
  import { tick } from "svelte";
  import { parseRows, pastedRows, rowsText } from "../../lib/rows";
  import type { KeyValue } from "../../lib/types";
  import Icon from "../Icon.svelte";
  import HeaderPresets from "./HeaderPresets.svelte";
  import VarInput from "./VarInput.svelte";

  interface Props {
    rows: KeyValue[];
    onChange: (rows: KeyValue[]) => void;
    nameLabel?: string;
    valueLabel?: string;
    /** Suggestions for names, such as common header names. */
    names?: string[];
    /** Names cannot be changed or added (path parameters). */
    fixedNames?: boolean;
    toggles?: boolean;
    bulk?: boolean;
    /** Offer header presets beside Bulk edit. */
    presets?: boolean;
    label: string;
  }

  let {
    rows,
    onChange,
    nameLabel = "Name",
    valueLabel = "Value",
    names = [],
    fixedNames = false,
    toggles = true,
    bulk = true,
    presets = false,
    label,
  }: Props = $props();

  let bulkMode = $state(false);
  let bulkText = $state("");
  let table: HTMLDivElement;
  const listId = `names-${Math.random().toString(36).slice(2)}`;

  function edit(index: number, field: "name" | "value", value: string): void {
    const next = rows.map((row, i) => (i === index ? { ...row, [field]: value } : row));
    onChange(next);
  }

  function toggle(index: number): void {
    onChange(
      rows.map((row, i) => (i === index ? { ...row, enabled: row.enabled === false } : row)),
    );
  }

  function remove(index: number): void {
    onChange(rows.filter((_, i) => i !== index));
  }

  async function add(field: "name" | "value", value: string): Promise<void> {
    onChange([
      ...rows,
      { name: field === "name" ? value : "", value: field === "value" ? value : "", enabled: true },
    ]);
    await tick();
    const inputs = table.querySelectorAll<HTMLInputElement>(`[data-field="${field}"]`);
    const input = inputs[inputs.length - 2] ?? inputs[inputs.length - 1];
    input?.focus();
    input?.setSelectionRange(value.length, value.length);
  }

  /**
   * Fills rows from text pasted into a name cell: the first row takes the
   * place of row `index` and the others follow it. Without an index (the
   * row for adding) they all go at the end.
   */
  function paste(event: ClipboardEvent, index: number | null): void {
    const pasted = pastedRows(event.clipboardData?.getData("text/plain") ?? "");
    if (!pasted) return;
    event.preventDefault();
    const row = index === null ? undefined : rows[index];
    if (index === null || !row) {
      onChange([...rows, ...pasted]);
      return;
    }
    const [first, ...rest] = pasted;
    onChange([
      ...rows.slice(0, index),
      { ...row, name: first?.name ?? "", value: first?.value ?? "" },
      ...rest,
      ...rows.slice(index + 1),
    ]);
  }

  function openBulk(): void {
    bulkText = rowsText(rows);
    bulkMode = true;
  }

  function closeBulk(): void {
    onChange(parseRows(bulkText));
    bulkMode = false;
  }
</script>

<div class="kv" bind:this={table}>
  {#if bulkMode}
    <textarea
      class="input mono bulk"
      bind:value={bulkText}
      rows={Math.max(6, bulkText.split("\n").length + 1)}
      aria-label="{label}, one per line as name: value"
      spellcheck="false"></textarea>
    <p class="help">
      One per line as <code>name: value</code> or <code>name=value</code>, or with a tab between
      them. Start a line with <code>#</code> to keep it but switch it off.
    </p>
  {:else}
    <div class="grid" class:toggles role="table" aria-label={label}>
      <div class="head" role="row">
        {#if toggles}<span role="columnheader"><span class="sr-only">On</span></span>{/if}
        <span role="columnheader" class="bitmap">{nameLabel}</span>
        <span role="columnheader" class="bitmap">{valueLabel}</span>
        <span role="columnheader"><span class="sr-only">Remove</span></span>
      </div>
      {#each rows as row, i (i)}
        <div class="row" class:off={row.enabled === false} role="row">
          {#if toggles}
            <span role="cell" class="cell-check">
              <input
                type="checkbox"
                class="check"
                checked={row.enabled !== false}
                aria-label="Send {row.name || 'this row'}"
                onchange={() => toggle(i)}
              />
            </span>
          {/if}
          <span role="cell" onpaste={fixedNames ? undefined : (event) => paste(event, i)}>
            <VarInput
              value={row.name}
              onValue={(value) => edit(i, "name", value)}
              placeholder={nameLabel}
              label={nameLabel}
              field="name"
              list={names.length ? listId : undefined}
              readonly={fixedNames}
              off={row.enabled === false}
            />
          </span>
          <span role="cell">
            <VarInput
              value={row.value}
              onValue={(value) => edit(i, "value", value)}
              placeholder={valueLabel}
              label="{valueLabel} of {row.name || 'this row'}"
              field="value"
              off={row.enabled === false}
            />
          </span>
          <span role="cell">
            {#if !fixedNames}
              <button
                class="icon-btn"
                aria-label="Remove {row.name || 'this row'}"
                onclick={() => remove(i)}
              >
                <Icon name="close" size={16} />
              </button>
            {/if}
          </span>
        </div>
      {/each}
      {#if !fixedNames}
        <div class="row ghost" role="row">
          {#if toggles}<span role="cell"></span>{/if}
          <span role="cell" onpaste={(event) => paste(event, null)}>
            <input
              class="input mono"
              value=""
              placeholder="Add {nameLabel.toLowerCase()}"
              aria-label="Add {nameLabel.toLowerCase()}"
              data-field="name"
              list={names.length ? listId : undefined}
              spellcheck="false"
              oninput={(event) => {
                const value = event.currentTarget.value;
                event.currentTarget.value = "";
                void add("name", value);
              }}
            />
          </span>
          <span role="cell">
            <input
              class="input mono"
              value=""
              placeholder={valueLabel}
              aria-label="Add {valueLabel.toLowerCase()}"
              data-field="value"
              spellcheck="false"
              oninput={(event) => {
                const value = event.currentTarget.value;
                event.currentTarget.value = "";
                void add("value", value);
              }}
            />
          </span>
          <span role="cell"></span>
        </div>
      {/if}
    </div>
  {/if}
  {#if bulk && !fixedNames}
    <div class="tools">
      {#if presets && !bulkMode}<HeaderPresets {rows} {onChange} />{/if}
      <button class="btn quiet" onclick={() => (bulkMode ? closeBulk() : openBulk())}>
        {bulkMode ? "Back to table" : "Bulk edit"}
      </button>
    </div>
  {/if}
  {#if names.length}
    <datalist id={listId}>
      {#each names as name (name)}<option value={name}></option>{/each}
    </datalist>
  {/if}
</div>

<style>
  .kv {
    display: grid;
    gap: var(--s2);
  }

  .grid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) var(--icon);
  }

  .grid.toggles {
    grid-template-columns: auto minmax(0, 2fr) minmax(0, 3fr) var(--icon);
  }

  .head,
  .row {
    display: contents;
  }

  .head span {
    padding: 0 0 6px 9px;
    color: var(--ink-3);
    border-bottom: 1px solid var(--rule);
  }

  .head span:first-child {
    padding-left: 0;
  }

  .row > span {
    display: flex;
    align-items: center;
    min-width: 0;
    border-bottom: 1px solid var(--rule-3);
  }

  .cell-check {
    padding: 0 var(--s2) 0 2px;
  }

  .row :global(.input) {
    width: 100%;
    height: 30px;
    border-color: transparent;
    background: transparent;
  }

  .row :global(.input:hover) {
    background: var(--fill);
  }

  .row :global(.input:focus) {
    border-color: var(--primary);
    background: var(--fill);
  }

  /* With variables marked, the field behind the input carries its colour. */
  .row :global(.var-input.marked) {
    background: transparent;
  }

  .row :global(.var-input.marked:focus-within) {
    background: var(--fill);
  }

  .row :global(.var-input.marked .input:focus) {
    background: transparent;
  }

  .row.off :global(.input) {
    color: var(--ink-3);
    text-decoration: line-through;
    text-decoration-color: var(--t4);
  }

  .row.off :global(.var-input.marked .input) {
    color: transparent;
  }

  .ghost .input::placeholder {
    color: var(--t5);
  }

  .bulk {
    width: 100%;
    min-height: 140px;
    font-size: var(--fs-code);
    line-height: 1.55;
  }

  .help {
    margin: 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  .help code {
    font-family: var(--font-code);
  }

  .tools {
    display: flex;
    justify-content: flex-end;
  }
</style>
