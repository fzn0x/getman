// Turning stored requests into complete drafts the editors can bind to,
// and back into the compact form saved to disk.

import { liveDraft, liveRequest } from "./realtime";
import type { Auth, Body, Draft, KeyValue, Request, Settings } from "./types";

/** A deep copy that also works on Svelte's reactive proxies. */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

export function newDraft(name = "Untitled request"): Draft {
  return toDraft({ name, method: "GET", url: "" });
}

/** A new gRPC request, without a method until one is chosen. */
export function newGrpcDraft(name = "Untitled call"): Draft {
  return toDraft({ name, kind: "grpc", method: "", url: "" });
}

export function toDraft(request: Request): Draft {
  const kind = request.kind ?? "http";
  return {
    name: request.name ?? "",
    // gRPC methods are names such as shop.Orders/Get, not HTTP tokens.
    method: kind === "http" ? (request.method || "GET").toUpperCase() : (request.method ?? ""),
    url: request.url ?? "",
    grpc: {
      proto: request.grpc?.proto ?? "",
      tls: request.grpc?.tls ?? false,
      message: request.grpc?.message ?? "",
    },
    description: request.description ?? "",
    path_params: { ...(request.path_params ?? {}) },
    disabled_params: (request.disabled_params ?? []).map((p) => ({ ...p, enabled: false })),
    headers: (request.headers ?? []).map((h) => ({ ...h, enabled: h.enabled !== false })),
    body: clone(request.body ?? { type: "none" }) as Body,
    auth: clone(request.auth ?? { type: "inherit" }) as Auth,
    variables: { ...(request.variables ?? {}) },
    scripts: {
      pre_request: request.scripts?.pre_request ?? "",
      post_response: request.scripts?.post_response ?? "",
    },
    checks: [...(request.checks ?? [])],
    captures: { ...(request.captures ?? {}) },
    settings: { ...(request.settings ?? {}) },
    ...liveDraft(request),
  };
}

/** The draft as a request to save or send, without empty rows. */
export function toRequest(draft: Draft): Request {
  const filled = <T extends { name: string; value?: string }>(rows: T[]) =>
    rows.filter((r) => r.name.trim() !== "" || (r.value ?? "").trim() !== "");
  const body = clone(draft.body);
  if (body.type === "form") body.fields = filled(body.fields);
  if (body.type === "multipart") body.fields = filled(body.fields);
  if (body.type === "graphql" && !body.operation_name?.trim()) delete body.operation_name;
  const settings: Settings = {};
  for (const [key, value] of Object.entries(draft.settings)) {
    if (value !== null && value !== undefined && value !== "") {
      (settings as Record<string, unknown>)[key] = value;
    }
  }
  const http = draft.kind === "http";
  return {
    name: draft.name,
    ...(http ? {} : { kind: draft.kind }),
    method: http ? draft.method.trim().toUpperCase() || "GET" : draft.method.trim(),
    url: draft.url,
    ...(draft.kind === "grpc" ? { grpc: { ...draft.grpc } } : {}),
    description: draft.description,
    path_params: { ...draft.path_params },
    disabled_params: filled(draft.disabled_params).map((p) => ({ ...p, enabled: false })),
    headers: filled(draft.headers),
    body,
    auth: clone(draft.auth),
    variables: Object.fromEntries(
      Object.entries(draft.variables).filter(([name]) => name.trim() !== ""),
    ),
    scripts: { ...draft.scripts },
    checks: draft.checks.filter((c) => c.trim() !== ""),
    captures: Object.fromEntries(
      Object.entries(draft.captures).filter(([name, target]) => name.trim() && target.trim()),
    ),
    settings,
    ...liveRequest(draft),
  };
}

/** A stable fingerprint of what would be saved, for telling a draft is dirty. */
export function fingerprint(draft: Draft): string {
  return JSON.stringify(toRequest(draft));
}

export function emptyAuth(type: Auth["type"]): Auth {
  switch (type) {
    case "basic":
    case "digest":
      return { type, username: "", password: "" };
    case "bearer":
      return { type, token: "" };
    case "api_key":
      return { type, key: "X-API-Key", value: "", in: "header" };
    case "oauth2":
      return {
        type,
        grant: "client_credentials",
        token_url: "",
        client_id: "",
        client_auth: "basic",
      };
    case "aws_sigv4":
      return { type, access_key: "", secret_key: "", region: "", service: "" };
    case "jwt":
      return { type, algorithm: "HS256", payload: "{\n  \n}" };
    case "asap":
      return { type, issuer: "", audience: "", key_id: "" };
    case "oauth1":
      return { type, consumer_key: "" };
    case "hawk":
      return { type, id: "", key: "" };
    case "edgegrid":
      return { type, client_token: "", client_secret: "", access_token: "" };
    default:
      return { type };
  }
}

export const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";

/**
 * Changes a body's type. Given the draft it belongs to as `owner`, a type
 * brings back what it held when it was last left in that draft. Until
 * then, and without an owner, it starts from the current body, as
 * `bodyAs` turns it.
 */
export function convertBody(body: Body, type: Body["type"], owner?: object): Body {
  if (owner && type !== body.type) {
    const memory = memoryOf(owner);
    memory.set(`body:${body.type}`, clone(body));
    const kept = memory.get(`body:${type}`) as Body | undefined;
    if (kept && !isEmptyBody(kept)) return clone(kept);
  }
  return bodyAs(body, type);
}

/**
 * The body as another type. Text carries across JSON, XML, Text and
 * GraphQL; fields carry across Form and Multipart, and become a JSON
 * object or URL-encoded text, which turn back into fields.
 */
function bodyAs(body: Body, type: Body["type"]): Body {
  const text =
    body.type === "json" || body.type === "xml" || body.type === "text"
      ? body.content
      : body.type === "graphql"
        ? body.query
        : null;
  const rows = rowsOf(body);
  const sent = (rows ?? []).filter((row) => row.enabled !== false && row.name !== "");
  switch (type) {
    case "json":
      if (text === null && sent.length > 0) {
        const object = Object.fromEntries(sent.map((row) => [row.name, row.value]));
        return { type, content: JSON.stringify(object, null, 2) };
      }
      return { type, content: text || "{\n  \n}" };
    case "xml":
      return { type, content: text ?? "" };
    case "text":
      if (text === null && sent.length > 0) {
        const content = sent
          .map((row) => `${formEncode(row.name)}=${formEncode(row.value)}`)
          .join("&");
        return { type, content, content_type: FORM_CONTENT_TYPE };
      }
      return { type, content: text ?? "" };
    case "form":
      return { type, fields: rows ?? [] };
    case "multipart":
      return {
        type,
        fields:
          body.type === "multipart"
            ? body.fields
            : (rows ?? []).map((row) => ({
                name: row.name,
                value: row.value,
                enabled: row.enabled !== false,
              })),
      };
    case "binary":
      return { type, file: body.type === "binary" ? body.file : "" };
    case "graphql":
      return { type, query: text ?? "", variables: "" };
    default:
      return { type: "none" };
  }
}

/**
 * A body as name and value rows, when it has that shape: form fields, the
 * text fields of a multipart body, a JSON object whose values are not
 * nested, or URL-encoded text.
 */
function rowsOf(body: Body): KeyValue[] | null {
  switch (body.type) {
    case "form":
      return body.fields;
    case "multipart":
      return body.fields
        .filter((field) => field.file === undefined || field.file === null)
        .map((field) => ({
          name: field.name,
          value: field.value ?? "",
          enabled: field.enabled !== false,
        }));
    case "json":
      return jsonRows(body.content);
    case "text": {
      const content = body.content.trim();
      const declared = (body.content_type ?? "").trim().toLowerCase();
      return declared.startsWith(FORM_CONTENT_TYPE) || URL_ENCODED.test(content)
        ? formRows(content)
        : null;
    }
    default:
      return null;
  }
}

/** Text such as `a=1&b=two&c`: pairs joined by `&`, the first with `=`, without spaces. */
const URL_ENCODED = /^[^\s=&]+=[^\s&]*(?:&[^\s=&]+(?:=[^\s&]*)?)*$/;

function jsonRows(content: string): KeyValue[] | null {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const rows: KeyValue[] = [];
  for (const [name, item] of Object.entries(value)) {
    if (item !== null && typeof item === "object") return null;
    rows.push({ name, value: typeof item === "string" ? item : String(item), enabled: true });
  }
  return rows;
}

function formRows(content: string): KeyValue[] {
  if (content === "") return [];
  return content.split("&").map((pair) => {
    const eq = pair.indexOf("=");
    return {
      name: formDecode(eq < 0 ? pair : pair.slice(0, eq)),
      value: eq < 0 ? "" : formDecode(pair.slice(eq + 1)),
      enabled: true,
    };
  });
}

/** URL-encodes as a form does, leaving `{{variables}}` as they are. */
function formEncode(text: string): string {
  return text
    .split(/(\{\{[^{}]*\}\})/)
    .map((part, i) => (i % 2 === 1 ? part : new URLSearchParams([["", part]]).toString().slice(1)))
    .join("");
}

function formDecode(text: string): string {
  const spaced = text.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
}

/** Whether a body holds nothing worth bringing back. */
function isEmptyBody(body: Body): boolean {
  switch (body.type) {
    case "json":
      return ["", "{}"].includes(body.content.replace(/\s/g, ""));
    case "xml":
    case "text":
      return body.content.trim() === "";
    case "form":
      return body.fields.every((row) => !row.name.trim() && !row.value.trim());
    case "multipart":
      return body.fields.every(
        (field) => !field.name.trim() && !field.value?.trim() && !field.file?.trim(),
      );
    case "binary":
      return body.file.trim() === "";
    case "graphql":
      return !body.query.trim() && !body.variables?.trim();
    default:
      return true;
  }
}

// What each body and auth type held before another was chosen, for each
// draft (or folder) they belong to. Kept only while the tab is open: the
// file holds one body and one auth.
const earlier = new WeakMap<object, Map<string, Body | Auth>>();

function memoryOf(owner: object): Map<string, Body | Auth> {
  let memory = earlier.get(owner);
  if (!memory) {
    memory = new Map();
    earlier.set(owner, memory);
  }
  return memory;
}

/**
 * Switches auth to another type. Basic and Digest take each other's
 * username and password; any other type brings back what it held when it
 * was last left in this draft.
 */
export function switchAuth(auth: Auth, type: Auth["type"], owner?: object): Auth {
  if (type === auth.type) return auth;
  const memory = owner ? memoryOf(owner) : null;
  memory?.set(`auth:${auth.type}`, clone(auth));
  if (
    (auth.type === "basic" || auth.type === "digest") &&
    (type === "basic" || type === "digest")
  ) {
    return { type, username: auth.username, password: auth.password };
  }
  const kept = memory?.get(`auth:${type}`) as Auth | undefined;
  return kept ? clone(kept) : emptyAuth(type);
}

export const BODY_TYPES: { type: Body["type"]; label: string }[] = [
  { type: "none", label: "None" },
  { type: "json", label: "JSON" },
  { type: "xml", label: "XML" },
  { type: "text", label: "Text" },
  { type: "form", label: "Form" },
  { type: "multipart", label: "Multipart" },
  { type: "binary", label: "File" },
  { type: "graphql", label: "GraphQL" },
];

export const AUTH_TYPES: { type: Auth["type"]; label: string }[] = [
  { type: "inherit", label: "Inherit from folder" },
  { type: "none", label: "No auth" },
  { type: "bearer", label: "Bearer token" },
  { type: "basic", label: "Basic" },
  { type: "api_key", label: "API key" },
  { type: "digest", label: "Digest" },
  { type: "oauth2", label: "OAuth 2.0" },
  { type: "oauth1", label: "OAuth 1.0a" },
  { type: "jwt", label: "JWT bearer" },
  { type: "aws_sigv4", label: "AWS Signature v4" },
  { type: "hawk", label: "Hawk" },
  { type: "edgegrid", label: "Akamai EdgeGrid" },
  { type: "asap", label: "Atlassian ASAP" },
];
