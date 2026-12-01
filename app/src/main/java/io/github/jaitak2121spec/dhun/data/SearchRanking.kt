package io.github.jaitak2121spec.dhun.data

import io.github.jaitak2121spec.dhun.data.model.SearchResult
import io.github.jaitak2121spec.dhun.data.model.Song
import java.text.Normalizer
import java.util.Locale

private val alteredRecording = Regex("\\b(?:cover|remix|slowed|sped[ -]?up|reverb|nightcore|karaoke)\\b", RegexOption.IGNORE_CASE)
private fun searchWords(value: String) = Normalizer.normalize(value, Normalizer.Form.NFKC).lowercase(Locale.ROOT)
    .replace(Regex("[^\\p{L}\\p{N}\\p{M}]+"), " ").trim().split(' ').filter { it.isNotEmpty() }

/** Rank only song slots. Preserve album/artist results and intentional remix searches. */
fun rankSearchResults(query: String, rows: List<SearchResult>): List<SearchResult> {
    val words = searchWords(query)
    if (words.isEmpty()) return rows
    fun score(song: Song): Int {
        val tokens = searchWords(song.title + " " + song.artist).toSet()
        val relevance = words.count { it in tokens } * 100
        return relevance - if (!alteredRecording.containsMatchIn(query) && alteredRecording.containsMatchIn(song.title)) 40 else 0
    }
    val songs = rows.mapNotNull { when (it) { is SearchResult.Track -> it.song; is SearchResult.TopTrack -> it.song; else -> null } }.sortedByDescending(::score).iterator()
    return rows.map { when (it) { is SearchResult.Track -> SearchResult.Track(songs.next()); is SearchResult.TopTrack -> SearchResult.TopTrack(songs.next()); else -> it } }
}
