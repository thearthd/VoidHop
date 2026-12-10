import {
  authenticate, errorResponse, enforceIpLimit, enforceUserLimit, jsonResponse,
  preflight, readJson, supabase, enforceClientBuild,
} from "../_shared/security.ts";

// Server-owned prices. Keep these synchronized with the display values in
// js/skins.js. Public Storage files can no longer change a purchase price.
const SHOP_ITEMS: Record<string, { type: string; currency: "coins" | "fragments"; price: number; ownedKey: string }> = {
  beachball: { type: "ball_skin", currency: "coins", price: 150, ownedKey: "ownedBalls" },
  soccer: { type: "ball_skin", currency: "coins", price: 300, ownedKey: "ownedBalls" },
  bundle_disco: { type: "tile_bundle", currency: "coins", price: 800, ownedKey: "ownedTileBundles" },
  voidhopmenuOG: { type: "menu_song", currency: "fragments", price: 10, ownedKey: "ownedSongs" },
};

Deno.serve(async (req) => {
  const options = preflight(req);
  if (options) return options;
  if (req.method !== "POST") return errorResponse(req, "Method not allowed.", 405);
  const versionBlock = await enforceClientBuild(req);
  if (versionBlock) return versionBlock;
  if (!(await enforceIpLimit(req, "purchase-edge-ip", 120, 60))) {
    return errorResponse(req, "Too many requests from this network. Please slow down.", 429);
  }

  const auth = await authenticate(req);
  if (auth.ok === false) return errorResponse(req, auth.error, auth.status);
  if (!(await enforceUserLimit(req, auth.username, "purchase", 8, 40, 60))) {
    return errorResponse(req, "Too many purchase attempts. Please slow down.", 429);
  }

  const parsed = await readJson(req);
  if (parsed.error) return errorResponse(req, parsed.error, 400);
  const itemId = parsed.data.itemId;
  if (typeof itemId !== "string" || !/^[a-z0-9_:-]{1,80}$/i.test(itemId)) {
    return errorResponse(req, "Invalid item.", 400);
  }

  try {
    const item = SHOP_ITEMS[itemId];
    if (!item) return errorResponse(req, "Item is not available for purchase.", 404);

    const { data, error } = await supabase.rpc("voidhop_purchase_item", {
      p_username: auth.username,
      p_item_id: itemId,
      p_owned_key: item.ownedKey,
      p_currency: item.currency,
      p_price: item.price,
    });
    if (error) {
      console.error("Purchase RPC failed:", error.message);
      return errorResponse(req, "Purchase could not be completed.", 500);
    }

    if (!data?.ok) {
      const messages: Record<string, string> = {
        already_owned: "Already owned.",
        insufficient_funds: `Not enough ${item.currency}.`,
        not_found: "Account not found.",
        invalid_purchase: "Item is not available for purchase.",
      };
      const status = data?.reason === "not_found" ? 404 : data?.reason === "insufficient_funds" ? 409 : 400;
      return errorResponse(req, messages[data?.reason] || "Purchase failed.", status);
    }

    return jsonResponse(req, {
      ok: true,
      itemId,
      type: item.type,
      price: item.price,
      currency: item.currency,
      coins: data.coins,
      fragments: data.fragments,
      [item.ownedKey]: data.owned,
    });
  } catch (error) {
    console.error("Purchase endpoint error:", error);
    return errorResponse(req, "Purchase could not be completed.", 503);
  }
});
