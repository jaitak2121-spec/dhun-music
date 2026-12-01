package io.github.jaitak2121spec.dhun.data

/** One exact-query action, then bounded unique local/remote completions. */
fun searchCompletions(input: String, recent: List<String>, remote: List<String> = emptyList()): List<String> {
    val query = input.trim().take(160)
    if (query.isEmpty()) return emptyList()
    return (listOf(query) + recent.filter { it.contains(query, ignoreCase = true) } + remote + recent.filter { nearSearchQuery(query, it) })
        .map { it.trim().take(160) }.filter { it.isNotEmpty() }
        .distinctBy { it.lowercase(java.util.Locale.ROOT) }.take(7)
}

/** One mistyped character in a recent query; never rewrites the submitted search. */
internal fun nearSearchQuery(input: String, saved: String): Boolean {
    val a = input.lowercase(java.util.Locale.ROOT); val b = saved.lowercase(java.util.Locale.ROOT)
    if (a.length < 4 || kotlin.math.abs(a.length - b.length) > 1) return false
    var i = 0; var j = 0; var edits = 0
    while (i < a.length && j < b.length) {
        if (a[i] == b[j]) { i++; j++; continue }
        if (++edits > 1) return false
        when { a.length > b.length -> i++; b.length > a.length -> j++; else -> { i++; j++ } }
    }
    return edits + (a.length - i) + (b.length - j) <= 1
}
