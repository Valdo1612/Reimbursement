import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  statusFeed: defineTable({
    username: v.string(),
    requestId: v.string(),
    nomor: v.string(),
    status: v.string(),
    note: v.string(),
    at: v.number(),
  })
    .index("by_username", ["username"])
    .index("by_request", ["requestId"]),
});
