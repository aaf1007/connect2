import * as api from "@connect2/api-client";
import { afterEach, expect, test, vi } from "vitest";

const id = "1ba25828-1410-46a7-b22e-773fbb498fa2";
const draft = { kind: "skill", id, details: { name: "Python" } } as const;
const saved = { ...draft, source_kind: "manual", source_note: null, version: 1 } as const;
const request = vi.fn();
function client() {
  vi.stubGlobal("fetch", request);
  return api.profileClient("http://localhost:8000", "session", new AbortController().signal);
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("sends credentials only to the configured API and conditions updates and removal", async () => {
  request
    .mockResolvedValueOnce(Response.json([saved]))
    .mockResolvedValueOnce(Response.json(saved, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ ...saved, version: 2 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const facts = client();
  expect(await facts.list()).toEqual([saved]);
  await facts.save(draft);
  await facts.save(draft, 1);
  await facts.remove({ ...saved, version: 2 });
  expect(
    request.mock.calls.map(([url, opts]) => [
      url.href,
      opts.method,
      new Headers(opts.headers).get("If-Match"),
    ]),
  ).toEqual([
    ["http://localhost:8000/profile/facts", "GET", null],
    ["http://localhost:8000/profile/facts", "POST", null],
    [`http://localhost:8000/profile/facts/${id}`, "PUT", '"1"'],
    [`http://localhost:8000/profile/facts/${id}`, "DELETE", '"2"'],
  ]);
  for (const [, options] of request.mock.calls) {
    expect(options.redirect).toBe("error");
    expect(options.cache).toBe("no-store");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer session");
  }
  expect(JSON.parse(request.mock.calls[2][1].body)).toEqual({
    kind: "skill",
    details: draft.details,
  });
});

test.for([{}, [draft], [{ ...saved, details: { name: 4 } }], [{ ...saved, version: 0 }]])(
  "rejects malformed profile data %#",
  async (body) => {
    request.mockResolvedValue(Response.json(body));
    await expect(client().list()).rejects.toThrow();
  },
);
