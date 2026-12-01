package io.github.jaitak2121spec.dhun
import io.github.jaitak2121spec.dhun.data.rankSearchResults
import io.github.jaitak2121spec.dhun.data.searchCompletions
import io.github.jaitak2121spec.dhun.data.model.SearchResult
import io.github.jaitak2121spec.dhun.data.model.Song
import org.junit.Assert.*
import org.junit.Test
class SearchRankingTest {
    @Test fun `originals lead without discarding requested covers or Unicode titles`() {
        val original = Song(videoId = "aaaaaaaaaaa", title = "Pal Pal", artist = "Artist", thumbnailUrl = null)
        val cover = original.copy(videoId = "bbbbbbbbbbb", title = "Pal Pal cover")
        val rows = listOf(SearchResult.TopTrack(cover), SearchResult.Track(original))
        assertEquals(original, (rankSearchResults("Pal Pal", rows).first() as SearchResult.TopTrack).song)
        assertEquals(cover, (rankSearchResults("Pal Pal cover", rows).first() as SearchResult.TopTrack).song)
        val hindi = original.copy(title = "तुम ही हो")
        assertEquals(hindi, (rankSearchResults("तुम ही हो", listOf(SearchResult.Track(cover), SearchResult.Track(hindi))).first() as SearchResult.Track).song)
    }
    @Test fun `a typo offers recent correction while retaining exact input`() {
        assertEquals(listOf("coldplax", "coldplay"), searchCompletions("coldplax", listOf("coldplay")))
        assertEquals(listOf("other"), searchCompletions("other", listOf("coldplay")))
    }
}
