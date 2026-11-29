/*
 * What the app has told the signed-in user (H32), from Ledger's API (hex-project's NotificationController): theirs wherever they
 * work, so these aren't about an organization and take no id.
 *   notifications        a page of them, newest first — or only the unread — with how many there are in all and how many are unread
 *   unreadCount          how many are unread: a page of one, for the bell
 *   markRead, markAllRead, remove
 *                        one read, all read, one deleted
 * A notification's words are the `message` of its data; one without any, whatever the app may add later, is shown by what it was.
 */
import { request } from "@/api/client";
import { readNames } from "@/api/scope";
import type { AppNotification, NotificationPage } from "@/api/types";

export async function notifications(options: { page?: number; perPage?: number; unread?: boolean } = {}): Promise<NotificationPage> {
  const asked = new URLSearchParams();

  if(options.page && options.page > 1)
    asked.set("page", String(options.page));

  if(options.perPage)
    asked.set("per_page", String(options.perPage));

  if(options.unread)
    asked.set("unread", "1");

  const read = readNames(await request("GET", `/user/notifications${asked.size ? `?${asked}` : ""}`));

  if(typeof read != "object" || read === null || !("notifications" in read) || !Array.isArray(read.notifications))
    throw new Error("The server's answer about notifications isn't one.");

  const { notifications: items, total, unread, page, pageSize } = read as { notifications: readonly Record<string, unknown>[]; total: number; unread: number; page: number; pageSize: number };

  return { notifications: items.map(notificationOf), total, unread, page, pageSize };
}

export async function unreadCount(): Promise<number> {
  return (await notifications({ perPage: 1 })).unread;
}

export async function markRead(id: string): Promise<void> {
  await request("POST", `/user/notifications/${id}/read`);
}

export async function markAllRead(): Promise<void> {
  await request("POST", "/user/notifications/read");
}

export async function remove(id: string): Promise<void> {
  await request("DELETE", `/user/notifications/${id}`);
}

function notificationOf(item: Record<string, unknown>): AppNotification {
  const data = typeof item.data == "object" && item.data !== null ? item.data as Record<string, unknown> : {};
  const type = String(item.type ?? "");

  return {
    id: String(item.id ?? ""),
    type,
    message: typeof data.message == "string" && data.message ? data.message : type.replace(/([a-z])([A-Z])/g, "$1 $2"),
    readAt: typeof item.readAt == "string" ? item.readAt : null,
    createdAt: String(item.createdAt ?? ""),
  };
}
