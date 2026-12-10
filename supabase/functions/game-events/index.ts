import {
  authenticate, enforceIpLimit, enforceUserLimit, errorResponse,
  jsonResponse, preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BOARD_ASSET_RE = /^[a-z0-9][a-z0-9._-]{0,99}\.(?:png|jpe?g|webp|gif)$/i;
const ALLOWED_TAGS = new Set(["p", "div", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "hr", "span", "a"]);
const VOID_TAGS = new Set(["br", "hr"]);

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

function safeLinkUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (!["https:", "http:", "mailto:"].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

function safeBoardAsset(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const filename = value.trim();
  return BOARD_ASSET_RE.test(filename) && !filename.includes("..") ? filename : null;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// The editor stores only a small formatting allowlist. This intentionally
// removes scripts, embedded documents, event handlers, arbitrary styles,
// classes, IDs, and all non-HTTPS image sources before saving public content.
function sanitizeEventHtml(value: unknown): string {
  if (typeof value !== "string") return "";
  let html = value.slice(0, 50_000).replace(/\0/g, "");
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(/<(script|style|iframe|object|embed|svg|math|form|input|textarea|select|video|audio)[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  html = html.replace(/<(script|style|iframe|object|embed|svg|math|form|input|textarea|select|video|audio)[^>]*\/?\s*>/gi, "");

  let discardedAnchorDepth = 0;
  return html.replace(/<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi, (whole, closingRaw: string, tagRaw: string, rawAttrs: string) => {
    const tag = String(tagRaw).toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    const closing = String(closingRaw) === "/";
    if (closing) {
      if (tag === "a" && discardedAnchorDepth > 0) { discardedAnchorDepth--; return ""; }
      return VOID_TAGS.has(tag) ? "" : `</${tag}>`;
    }
    if (VOID_TAGS.has(tag)) return `<${tag}>`;

    if (tag === "a") {
      const attrs: Record<string, string> = {};
      for (const match of String(rawAttrs).matchAll(/([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
        attrs[String(match[1]).toLowerCase()] = String(match[2] ?? match[3] ?? match[4] ?? "");
      }
      const href = safeLinkUrl(attrs.href);
      if (!href) { discardedAnchorDepth++; return ""; }
      const showImage = attrs["data-show-image"] === "true" && !!safeHttpsUrl(href);
      return `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer"${showImage ? ' data-show-image="true"' : ""}>`;
    }

    if (tag === "li") {
      const indentMatch = String(rawAttrs).match(/data-vh-indent\s*=\s*["']?([1-6])/i);
      return indentMatch ? `<li data-vh-indent="${indentMatch[1]}">` : "<li>";
    }

    if (tag === "span") {
      const styleMatch = String(rawAttrs).match(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const style = String(styleMatch?.[1] ?? styleMatch?.[2] ?? "");
      const pixelSizeMatch = style.match(/font-size\s*:\s*(12|14|16|18|20|24|28|32)px\b/i);
      if (pixelSizeMatch) return `<span style="font-size:${pixelSizeMatch[1]}px">`;
      // Preserve legacy event pages that were saved with the previous em scale.
      const legacySizeMatch = style.match(/font-size\s*:\s*(0\.8|0\.9|1|1\.1|1\.25|1\.5|1\.75|2)em\b/i);
      return legacySizeMatch ? `<span style="font-size:${legacySizeMatch[1]}em">` : "<span>";
    }
    return `<${tag}>`;
  });
}

function plainTextFromHtml(html: string): string {
  return html.replace(/<\/(p|h[2-4]|li|blockquote)>/gi, "\n")
    .replace(/<br\s*>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').trim().slice(0, 40_000);
}

function safeGalleryImages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    const url = safeHttpsUrl(item);
    if (url && !result.includes(url)) result.push(url);
    if (result.length >= 12) break;
  }
  return result;
}

async function getRole(username: string): Promise<string | null> {
  const { data, error } = await supabase.from("voidhop_admin_roles")
    .select("role").eq("username", username).maybeSingle();
  if (error) throw error;
  return data?.role || null;
}

async function writeEventAudit(actor: string, action: string, details: Record<string, unknown>) {
  const { error } = await supabase.from("voidhop_admin_audit_log").insert({
    actor_username: actor, action, target_username: null, run_id: null, details,
  });
  if (error) console.error("[game-events] Audit write failed:", error.code, error.message);
  return !error;
}

function mapEvent(row: any) {
  const contentHtml = sanitizeEventHtml(row.content_html || "");
  const showImageLinks = [...contentHtml.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*data-show-image="true"[^>]*>/gi)]
    .map((match) => match[1].replace(/&amp;/g, "&"));
  const galleryImages = safeGalleryImages([...safeGalleryImages(row.gallery_images), ...showImageLinks]);
  return {
    event_id: row.event_id,
    title: String(row.title || "VoidHop Event").slice(0, 120),
    tags: Array.isArray(row.tags) ? row.tags.map((tag: unknown) => String(tag || "").trim().slice(0, 24)).filter(Boolean).slice(0, 8) : [],
    content: String(row.content || "").slice(0, 40_000),
    content_html: contentHtml,
    gallery_images: galleryImages,
    image_url: safeHttpsUrl(row.image_url), // legacy v34 cover image support
    published_at: row.published_at,
    updated_at: row.updated_at || row.published_at,
    sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    is_published: row.is_published === true,
  };
}

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (!(await enforceIpLimit(req, "game-events-ip", 60, 60))) {
    return errorResponse(req, "Too many events requests. Slow down.", 429);
  }

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      const adminMode = url.searchParams.get("admin") === "1";
      let username: string | null = null;
      if (adminMode) {
        const auth = await authenticate(req);
        if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
        username = auth.username;
        if (!(await enforceUserLimit(req, username, "game-events-admin-user", 30, 60, 60))) {
          return errorResponse(req, "Too many event administration requests. Slow down.", 429);
        }
        if (!(await getRole(username))) return errorResponse(req, "Administrator access is required.", 403);
      }

      let query = supabase.from("game_events")
        .select("event_id,title,tags,content,content_html,gallery_images,image_url,published_at,updated_at,sort_order,is_published")
        .order("published_at", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(adminMode ? 100 : 50);
      if (!adminMode) query = query.eq("is_published", true);
      const [eventsResult, settingsResult] = await Promise.all([
        query,
        supabase.from("game_event_settings").select("board_image_asset").eq("setting_id", 1).maybeSingle(),
      ]);
      if (eventsResult.error || settingsResult.error) {
        const error = eventsResult.error || settingsResult.error;
        console.error("[game-events] Query failed:", error.code, error.message);
        return errorResponse(req, "Events are temporarily unavailable. Check the event editor migration and function logs.", 500);
      }
      const events = (eventsResult.data || []).map(mapEvent);
      const latestUpdatedAt = events.reduce((latest: string, event: any) => {
        const candidate = String(event.updated_at || event.published_at || "");
        return candidate > latest ? candidate : latest;
      }, "");
      return jsonResponse(req, {
        ok: true, events, latestUpdatedAt,
        boardImageAsset: safeBoardAsset(settingsResult.data?.board_image_asset) || "vhub_v1.00.png",
        ...(adminMode ? { role: await getRole(username as string) } : {}),
      });
    }

    if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
    const versionBlock = await enforceClientBuild(req);
    if (versionBlock) return versionBlock;
    const auth = await authenticate(req);
    if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
    if (!(await enforceUserLimit(req, auth.username, "game-events-admin-user", 30, 60, 60))) {
      return errorResponse(req, "Too many event administration requests. Slow down.", 429);
    }
    const role = await getRole(auth.username);
    if (!role) return errorResponse(req, "Administrator access is required.", 403);

    const parsed = await readJson(req, 96 * 1024);
    if (parsed.error) return errorResponse(req, parsed.error, 400);
    const body = parsed.data;

    if (body.action === "save_settings") {
      const filename = safeBoardAsset(body.boardImageAsset);
      if (!filename) return errorResponse(req, "Enter an image filename such as vhub_v1.00.png. Paths and URLs are not accepted here.", 400);
      const { error } = await supabase.from("game_event_settings").upsert({
        setting_id: 1, board_image_asset: filename, updated_by: auth.username, updated_at: new Date().toISOString(),
      }, { onConflict: "setting_id" });
      if (error) {
        console.error("[game-events] Board image save failed:", error.code, error.message);
        return errorResponse(req, "Could not save the Events board artwork.", 500);
      }
      const auditLogged = await writeEventAudit(auth.username, "update_event_board_art", { boardImageAsset: filename });
      return jsonResponse(req, { ok: true, boardImageAsset: filename, auditLogged });
    }

    if (body.action === "publish_event") {
      const eventId = typeof body.eventId === "string" ? body.eventId : "";
      if (!UUID_RE.test(eventId)) return errorResponse(req, "Event ID is invalid.", 400);
      const { data, error } = await supabase.from("game_events")
        .update({ is_published: true, published_at: new Date().toISOString() }).eq("event_id", eventId)
        .select("event_id,title,is_published,published_at,updated_at").maybeSingle();
      if (error || !data) {
        console.error("[game-events] Publish failed:", error?.code, error?.message);
        return errorResponse(req, "Could not publish that event.", 500);
      }
      const auditLogged = await writeEventAudit(auth.username, "publish_event", { eventId, title: data.title });
      return jsonResponse(req, { ok: true, event: data, auditLogged });
    }

    if (body.action === "delete_event") {
      const eventId = typeof body.eventId === "string" ? body.eventId : "";
      if (!UUID_RE.test(eventId)) return errorResponse(req, "Event ID is invalid.", 400);
      const { data, error } = await supabase.from("game_events").delete().eq("event_id", eventId)
        .select("event_id,title").maybeSingle();
      if (error || !data) {
        console.error("[game-events] Delete failed:", error?.code, error?.message);
        return errorResponse(req, "Could not delete that event.", 500);
      }
      const auditLogged = await writeEventAudit(auth.username, "delete_event", { eventId, title: data.title });
      return jsonResponse(req, { ok: true, deleted: eventId, auditLogged });
    }

    if (body.action === "archive_event") {
      const eventId = typeof body.eventId === "string" ? body.eventId : "";
      if (!UUID_RE.test(eventId)) return errorResponse(req, "Event ID is invalid.", 400);
      const { data, error } = await supabase.from("game_events")
        .update({ is_published: false }).eq("event_id", eventId)
        .select("event_id,title").maybeSingle();
      if (error || !data) {
        console.error("[game-events] Archive failed:", error?.code, error?.message);
        return errorResponse(req, "Could not archive that event.", 500);
      }
      const auditLogged = await writeEventAudit(auth.username, "archive_event", { eventId, title: data.title });
      return jsonResponse(req, { ok: true, archived: eventId, auditLogged });
    }

    if (body.action === "save_event") {
      const eventId = typeof body.eventId === "string" && body.eventId ? body.eventId : null;
      if (eventId && !UUID_RE.test(eventId)) return errorResponse(req, "Event ID is invalid.", 400);
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
      if (!title) return errorResponse(req, "Enter an event title.", 400);
      const contentHtml = sanitizeEventHtml(body.contentHtml);
      if (contentHtml.length > 40_000) return errorResponse(req, "Event content is too long.", 400);
      const content = plainTextFromHtml(contentHtml);
      const tags = Array.isArray(body.tags) ? [...new Set(body.tags.map((tag: unknown) => String(tag || "").trim().replace(/[<>]/g, "").slice(0, 24)).filter(Boolean))].slice(0, 8) : [];
      const galleryImages = safeGalleryImages(body.galleryImages);
      const requestedDate = typeof body.publishedAt === "string" ? new Date(body.publishedAt) : new Date();
      const publishedAt = Number.isFinite(requestedDate.getTime()) ? requestedDate.toISOString() : new Date().toISOString();
      const requestedPublish = body.isPublished === true;
      let isPublished = requestedPublish;
      if (eventId && !requestedPublish) {
        const existing = await supabase.from("game_events").select("is_published").eq("event_id", eventId).maybeSingle();
        isPublished = existing.data?.is_published === true;
      }
      const record = {
        title, tags, content, content_html: contentHtml, gallery_images: galleryImages,
        published_at: publishedAt, is_published: isPublished,
      };

      let saved: any = null;
      let error: any = null;
      if (eventId) {
        const result = await supabase.from("game_events").update(record).eq("event_id", eventId)
          .select("event_id,title,is_published,published_at,updated_at").maybeSingle();
        saved = result.data; error = result.error;
      } else {
        const result = await supabase.from("game_events").insert(record)
          .select("event_id,title,is_published,published_at,updated_at").single();
        saved = result.data; error = result.error;
      }
      if (error || !saved) {
        console.error("[game-events] Save failed:", error?.code, error?.message);
        return errorResponse(req, "Could not save the event. Check the event editor migration and function logs.", 500);
      }
      const action = !eventId ? "create_event" : isPublished ? "publish_event" : "update_event";
      const auditLogged = await writeEventAudit(auth.username, action, {
        eventId: saved.event_id, title, published: isPublished, galleryImageCount: galleryImages.length,
      });
      return jsonResponse(req, { ok: true, event: { ...saved, content_html: contentHtml, gallery_images: galleryImages }, auditLogged });
    }

    return errorResponse(req, "Unknown event administration action.", 400);
  } catch (error) {
    console.error("[game-events] Unhandled error:", error);
    return errorResponse(req, "The events request failed. Check the game-events function logs.", 500);
  }
});
