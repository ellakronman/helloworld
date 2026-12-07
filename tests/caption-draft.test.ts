import { test } from "node:test";
import assert from "node:assert/strict";
import { signDraft, readDraft, selectCaptions } from "../lib/caption-draft.ts";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key-not-for-production";
const captions = ["one", "two", "three", "four"];
test("selects only requested captions in original order", () => assert.deepEqual(selectCaptions(captions, [3, 1]), ["two", "four"]));
test("rejects empty, duplicate and invalid selections", () => {
 for (const input of [[], [1,1], [-1], [4], ["1"], null]) assert.equal(selectCaptions(captions,input),null);
});
test("signed draft binds generated content to owner", () => {
 const token = signDraft({userId:"a",imageUrl:"https://example.com/photo",description:"photo",captions});
 assert.deepEqual(readDraft(token,"a")?.captions,captions);
 assert.equal(readDraft(token,"b"),null);
 assert.equal(readDraft(token+"x","a"),null);
});
