import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

/** Simpan/perbarui status pengajuan supaya dashboard user ter-update realtime. */
export const push = mutation({
  args: {
    username: v.string(),
    requestId: v.string(),
    nomor: v.string(),
    status: v.string(),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("statusFeed")
      .withIndex("by_request", (q) => q.eq("requestId", args.requestId))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        username: args.username,
        nomor: args.nomor,
        status: args.status,
        note: args.note,
        at: Date.now(),
      });
      return existing._id;
    }
    return ctx.db.insert("statusFeed", { ...args, at: Date.now() });
  },
});

/** Hapus feed realtime milik sebuah pengajuan (dipakai saat data pengajuan dihapus). */
export const removeByRequest = mutation({
  args: { requestId: v.string() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("statusFeed")
      .withIndex("by_request", (q) => q.eq("requestId", args.requestId))
      .collect();
    for (const row of rows) await ctx.db.delete(row._id);
    return rows.length;
  },
});

/** Daftar status terbaru. username kosong = semua (untuk HRD/Finance/Super Admin). */
export const list = query({
  args: { username: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const uname = args.username;
    if (uname) {
      return ctx.db
        .query("statusFeed")
        .withIndex("by_username", (q) => q.eq("username", uname))
        .collect();
    }
    return ctx.db.query("statusFeed").collect();
  },
});
