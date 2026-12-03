import { describe, expect, it } from "vitest";
import { convertBody, FORM_CONTENT_TYPE, switchAuth } from "./draft";
import type { Auth, Body } from "./types";

const form: Body = {
  type: "form",
  fields: [
    { name: "user", value: "ana lee", enabled: true },
    { name: "token", value: "{{token}}", enabled: true },
    { name: "debug", value: "1", enabled: false },
  ],
};

describe("convertBody", () => {
  it("carries text across text types", () => {
    const json: Body = { type: "json", content: '{"a": 1}' };
    expect(convertBody(json, "text")).toEqual({ type: "text", content: '{"a": 1}' });
    expect(convertBody(json, "xml")).toEqual({ type: "xml", content: '{"a": 1}' });
    expect(convertBody({ type: "text", content: "hi" }, "graphql")).toEqual({
      type: "graphql",
      query: "hi",
      variables: "",
    });
  });

  it("turns form fields into URL-encoded text with the form content type", () => {
    expect(convertBody(form, "text")).toEqual({
      type: "text",
      content: "user=ana+lee&token={{token}}",
      content_type: FORM_CONTENT_TYPE,
    });
  });

  it("turns URL-encoded text back into form fields", () => {
    expect(convertBody({ type: "text", content: "user=ana+lee&q=a%26b&flag" }, "form")).toEqual({
      type: "form",
      fields: [
        { name: "user", value: "ana lee", enabled: true },
        { name: "q", value: "a&b", enabled: true },
        { name: "flag", value: "", enabled: true },
      ],
    });
  });

  it("reads text with the form content type even across lines", () => {
    const text: Body = { type: "text", content: "a=1&b=2\n", content_type: FORM_CONTENT_TYPE };
    expect(convertBody(text, "form")).toMatchObject({ fields: [{ name: "a" }, { name: "b" }] });
  });

  it("starts an empty form from text that is not URL-encoded", () => {
    expect(convertBody({ type: "text", content: "hello there" }, "form")).toEqual({
      type: "form",
      fields: [],
    });
  });

  it("turns form fields into a JSON object of the fields sent", () => {
    const body = convertBody(form, "json");
    expect(body.type).toBe("json");
    expect(JSON.parse((body as { content: string }).content)).toEqual({
      user: "ana lee",
      token: "{{token}}",
    });
  });

  it("turns a flat JSON object into form fields", () => {
    const json: Body = { type: "json", content: '{"name": "ana", "age": 30, "admin": false}' };
    expect(convertBody(json, "form")).toEqual({
      type: "form",
      fields: [
        { name: "name", value: "ana", enabled: true },
        { name: "age", value: "30", enabled: true },
        { name: "admin", value: "false", enabled: true },
      ],
    });
  });

  it("starts an empty form from nested or invalid JSON", () => {
    expect(convertBody({ type: "json", content: '{"a": {"b": 1}}' }, "form")).toEqual({
      type: "form",
      fields: [],
    });
    expect(convertBody({ type: "json", content: "[1, 2]" }, "form")).toEqual({
      type: "form",
      fields: [],
    });
    expect(convertBody({ type: "json", content: "{" }, "form")).toEqual({
      type: "form",
      fields: [],
    });
  });

  it("carries fields between form and multipart", () => {
    expect(convertBody(form, "multipart")).toEqual({
      type: "multipart",
      fields: [
        { name: "user", value: "ana lee", enabled: true },
        { name: "token", value: "{{token}}", enabled: true },
        { name: "debug", value: "1", enabled: false },
      ],
    });
    const multipart: Body = {
      type: "multipart",
      fields: [
        { name: "title", value: "Hi", enabled: true },
        { name: "photo", file: "fixtures/a.png", enabled: true },
      ],
    };
    expect(convertBody(multipart, "form")).toEqual({
      type: "form",
      fields: [{ name: "title", value: "Hi", enabled: true }],
    });
  });

  it("starts JSON from its placeholder when there is nothing to carry", () => {
    expect(convertBody({ type: "none" }, "json")).toEqual({ type: "json", content: "{\n  \n}" });
    expect(convertBody({ type: "form", fields: [] }, "json")).toEqual({
      type: "json",
      content: "{\n  \n}",
    });
  });
});

describe("convertBody in a draft", () => {
  it("brings back the fields after a round trip through text", () => {
    const draft = {};
    const text = convertBody(form, "text", draft);
    expect(text.type).toBe("text");
    const edited: Body = { type: "text", content: "something else" };
    expect(convertBody(edited, "form", draft)).toEqual(form);
    // And the text typed meanwhile comes back too.
    expect(convertBody(form, "text", draft)).toEqual(edited);
  });

  it("keeps each draft's types apart", () => {
    const one = {};
    const two = {};
    convertBody(form, "json", one);
    expect(convertBody({ type: "json", content: "{}" }, "form", two)).toEqual({
      type: "form",
      fields: [],
    });
  });

  it("converts when the remembered body is empty", () => {
    const draft = {};
    convertBody({ type: "json", content: "{\n  \n}" }, "form", draft);
    const json = convertBody(form, "json", draft);
    expect(json.type).toBe("json");
    expect(JSON.parse((json as { content: string }).content)).toMatchObject({ user: "ana lee" });
  });

  it("does not share what it returns with what it remembers", () => {
    const draft = {};
    convertBody(form, "text", draft);
    const back = convertBody({ type: "text", content: "" }, "form", draft);
    if (back.type === "form" && back.fields[0]) back.fields[0].value = "changed";
    const again = convertBody({ type: "text", content: "" }, "form", draft);
    expect(again).toEqual(form);
  });
});

describe("switchAuth", () => {
  it("brings back what a type held", () => {
    const draft = {};
    const bearer: Auth = { type: "bearer", token: "abc" };
    expect(switchAuth(bearer, "api_key", draft)).toMatchObject({ type: "api_key", value: "" });
    expect(switchAuth({ type: "none" }, "bearer", draft)).toEqual(bearer);
  });

  it("shares the username and password between Basic and Digest", () => {
    const basic: Auth = { type: "basic", username: "ana", password: "{{password}}" };
    expect(switchAuth(basic, "digest", {})).toEqual({
      type: "digest",
      username: "ana",
      password: "{{password}}",
    });
  });

  it("starts empty without a draft to remember in", () => {
    expect(switchAuth({ type: "bearer", token: "abc" }, "basic")).toEqual({
      type: "basic",
      username: "",
      password: "",
    });
  });
});
