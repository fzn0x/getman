import { describe, expect, it } from "vitest";
import { blankJsonVars, formatJson, prettyJson } from "./format";

describe("formatJson", () => {
  it("indents as JSON.stringify does", () => {
    const text = '{"a":1,"b":[true,null,{"c":"d"}],"e":{},"f":[ ]}';
    expect(formatJson(text, 2)).toBe(JSON.stringify(JSON.parse(text), null, 2));
  });

  it("puts JSON on one line", () => {
    expect(formatJson('{\n  "a": [1, 2],\n  "b": "x y"\n}', 0)).toBe('{"a":[1,2],"b":"x y"}');
  });

  it("keeps numbers as written", () => {
    expect(formatJson('{"id":9007199254740993,"price":1.50,"big":1e400}', 2)).toBe(
      '{\n  "id": 9007199254740993,\n  "price": 1.50,\n  "big": 1e400\n}',
    );
  });

  it("keeps strings as written, escapes and braces included", () => {
    const text = '{"s":"a \\"q\\" {{not}} \\\\","u":"\\u00e9 [x]"}';
    expect(formatJson(text, 0)).toBe(text);
  });

  it("keeps variables inside strings and where values go", () => {
    expect(formatJson('{"name":"{{name}}","id":{{id}},"tags":[{{tag}}]}', 2)).toBe(
      '{\n  "name": "{{name}}",\n  "id": {{id}},\n  "tags": [\n    {{tag}}\n  ]\n}',
    );
  });

  it("keeps a variable used as a key, next to the brace that opens the object", () => {
    expect(formatJson("{{{key}}: 1}", 2)).toBe("{\n  {{key}}: 1\n}");
  });

  it("throws on text that is not JSON", () => {
    expect(() => formatJson('{"a": }', 2)).toThrow();
    expect(() => formatJson("{{id}", 2)).toThrow();
  });
});

describe("blankJsonVars", () => {
  it("stands variables outside strings in for strings of the same length", () => {
    const text = '{"id": {{id}}, "name": "{{name}}"}';
    const blank = blankJsonVars(text);
    expect(blank).toBe('{"id": "____", "name": "{{name}}"}');
    expect(blank).toHaveLength(text.length);
    expect(() => JSON.parse(blank)).not.toThrow();
  });
});

describe("prettyJson", () => {
  it("leaves text that is not JSON as it is", () => {
    expect(prettyJson("not json")).toBe("not json");
  });

  it("keeps large IDs in responses", () => {
    expect(prettyJson('[{"id":12345678901234567890}]')).toBe(
      '[\n  {\n    "id": 12345678901234567890\n  }\n]',
    );
  });
});
