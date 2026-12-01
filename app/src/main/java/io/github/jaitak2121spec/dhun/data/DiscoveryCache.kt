package io.github.jaitak2121spec.dhun.data

import android.content.Context
import io.github.jaitak2121spec.dhun.data.model.HomeShelf
import io.github.jaitak2121spec.dhun.data.model.ShelfItem
import org.json.JSONArray
import org.json.JSONObject

/** One small on-device snapshot; a taste/learning change never reuses an older profile. */
class DiscoveryCache(context: Context) {
    private val prefs = context.getSharedPreferences("dhun_discovery_cache", Context.MODE_PRIVATE)
    fun read(key: String): List<HomeShelf> = runCatching {
        if (prefs.getString("key", null) != key || System.currentTimeMillis() - prefs.getLong("at", 0) !in 0..86_400_000L) return emptyList()
        val text = prefs.getString("shelves", null) ?: return emptyList()
        if (text.length > 100_000) return emptyList()
        val shelves = JSONArray(text)
        (0 until minOf(shelves.length(), 4)).map { i ->
            val shelf = shelves.getJSONObject(i); val items = shelf.getJSONArray("items")
            HomeShelf(title = shelf.getString("title"), subtitle = shelf.optString("subtitle"), items = (0 until minOf(items.length(), 18)).map { j ->
                val item = items.getJSONObject(j)
                ShelfItem(item.getString("title"), item.getString("artist"), item.optString("art").takeIf { it.isNotBlank() }, item.getString("id"), null)
            })
        }
    }.getOrDefault(emptyList())
    fun save(key: String, shelves: List<HomeShelf>) {
        if (shelves.isEmpty()) return
        val data = JSONArray()
        shelves.take(4).forEach { shelf ->
            val items = JSONArray()
            shelf.items.filter { it.videoId != null }.take(18).forEach { item -> items.put(JSONObject().put("id", item.videoId).put("title", item.title).put("artist", item.subtitle).put("art", item.thumbnailUrl.orEmpty())) }
            data.put(JSONObject().put("title", shelf.title).put("subtitle", shelf.subtitle.orEmpty()).put("items", items))
        }
        prefs.edit().putString("key", key).putLong("at", System.currentTimeMillis()).putString("shelves", data.toString()).apply()
    }
}
