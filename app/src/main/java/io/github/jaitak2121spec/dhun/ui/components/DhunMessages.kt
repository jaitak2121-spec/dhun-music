package io.github.jaitak2121spec.dhun.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import io.github.jaitak2121spec.dhun.BuildConfig
import io.github.jaitak2121spec.dhun.data.cloud.CloudAccounts
import kotlinx.coroutines.*
import okhttp3.Request
import okhttp3.OkHttpClient
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.time.Instant
import java.util.concurrent.TimeUnit

private val messageSessionId = java.util.UUID.randomUUID().toString()
private val messageHttp = OkHttpClient.Builder().callTimeout(6, TimeUnit.SECONDS).followRedirects(false).build()
private data class DhunNotice(val id: String, val title: String, val message: String, val action: String, val audience: String, val expires: Long)
private suspend fun fetchNotice(): DhunNotice? = withContext(Dispatchers.IO) {
    messageHttp.newCall(Request.Builder().url("${CloudAccounts.URL}/api/announcements").build()).execute().use { response ->
        if (!response.isSuccessful) return@use null
        val source = response.body?.source() ?: return@use null
        if (source.request(16_385)) return@use null
        val value = JSONObject(source.readUtf8()).optJSONObject("announcement") ?: return@use null
        if (!(value.optJSONArray("platforms")?.let { list -> (0 until list.length()).any { list.optString(it) == "android" } } ?: false)) return@use null
        val id = value.getString("id"); val title = value.getString("title"); val message = value.getString("message")
        val action = value.getString("action"); val audience = value.getString("audience"); val expires = Instant.parse(value.getString("expiresAt")).toEpochMilli()
        if (!id.matches(Regex("[a-f0-9-]{36}")) || title.length !in 1..80 || message.length !in 1..500 || action !in listOf("none", "signin", "download", "privacy", "feedback") || audience !in listOf("all", "guest", "signedin") || expires <= System.currentTimeMillis()) return@use null
        DhunNotice(id, title, message, action, audience, expires)
    }
}

/** Public notices do not send an account token or installation ID. */
@Composable
fun DhunMessages(signedIn: Boolean, onSignIn: () -> Unit) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val prefs = remember { context.getSharedPreferences("dhun_messages", Context.MODE_PRIVATE) }
    var notice by remember { mutableStateOf<DhunNotice?>(null) }
    var dismissed by remember { mutableStateOf(prefs.getString("dismissed", "")) }
    var feedback by remember { mutableStateOf(false) }
    var lastChecked by remember { mutableLongStateOf(0L) }
    var clock by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        val visits = prefs.getInt("homeVisits", 0) + if (prefs.getString("lastSession", null) == messageSessionId) 0 else 1
        prefs.edit().putInt("homeVisits", visits.coerceAtMost(3)).putString("lastSession", messageSessionId).apply()
        if (visits >= 3 && !prefs.getBoolean("feedbackAsked", false)) feedback = true
    }
    LaunchedEffect(feedback) { if (feedback) prefs.edit().putBoolean("feedbackAsked", true).apply() }
    LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (isActive) {
                clock = System.currentTimeMillis()
                val elapsed = android.os.SystemClock.elapsedRealtime()
                if (lastChecked == 0L || elapsed - lastChecked >= 15 * 60_000L) {
                    lastChecked = elapsed
                    try { notice = fetchNotice() } catch (error: CancellationException) { throw error } catch (_: Exception) { notice = null }
                }
                delay(60_000L)
            }
        }
    }
    val visible = notice?.takeIf { it.id != dismissed && it.expires > clock && (it.audience == "all" || (it.audience == "signedin") == signedIn) }
    if (visible != null) OutlinedCard(Modifier.fillMaxWidth().padding(horizontal = PAGE_GUTTER, vertical = 8.dp)) {
        Column(Modifier.padding(16.dp)) {
            Text(visible.title, style = MaterialTheme.typography.titleMedium)
            Text(visible.message, Modifier.padding(top = 8.dp))
            Row {
                if (visible.action != "none") TextButton(onClick = {
                    when (visible.action) {
                        "signin" -> onSignIn()
                        "feedback" -> feedback = true
                        else -> context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(CloudAccounts.URL + if (visible.action == "download") "/download" else "/#privacy")))
                    }
                }) { Text(when (visible.action) { "signin" -> if (signedIn) "Your profile" else "Sign in"; "feedback" -> "Send feedback"; "download" -> "Downloads"; else -> "Privacy" }) }
                TextButton(onClick = { dismissed = visible.id; prefs.edit().putString("dismissed", visible.id).apply() }) { Text("Dismiss") }
            }
        }
    }
    TextButton(onClick = { feedback = true }, modifier = Modifier.padding(horizontal = PAGE_GUTTER)) { Text("Help shape Dhun · Send feedback") }
    if (feedback) DhunFeedbackDialog { feedback = false }
}

@Composable
fun DhunFeedbackDialog(onDismiss: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val receipts = remember { context.getSharedPreferences("review_receipts", Context.MODE_PRIVATE) }
    var name by remember { mutableStateOf("") }; var review by remember { mutableStateOf("") }; var improvement by remember { mutableStateOf("") }
    var rating by remember { mutableIntStateOf(0) }; var busy by remember { mutableStateOf(false) }; var message by remember { mutableStateOf("") }
    AlertDialog(onDismissRequest = { if (!busy) onDismiss() }, title = { Text("Help shape Dhun") }, text = {
        Column(Modifier.heightIn(max = 440.dp).verticalScroll(rememberScrollState())) {
            Text("No sign-in needed. Your name, rating and feedback go privately to the Dhun team with your platform and app version. Please leave out personal or sensitive details.", style = MaterialTheme.typography.bodySmall)
            TextButton(enabled = !busy, onClick = { scope.launch {
                busy = true
                try {
                    val saved = receipts.getString("tokens", "[]") ?: "[]"
                    message = if (saved == "[]") "No replies yet on this device." else withContext(Dispatchers.IO) {
                        val data = JSONObject().put("receipts", org.json.JSONArray(saved))
                        val request = Request.Builder().url("${CloudAccounts.URL}/api/feedback/replies")
                            .post(data.toString().toRequestBody("application/json".toMediaType())).build()
                        messageHttp.newCall(request).execute().use { response ->
                            check(response.isSuccessful)
                            val rows = JSONObject(response.body!!.string()).getJSONArray("replies")
                            (0 until rows.length()).joinToString("\n\n") { index ->
                                val row = rows.getJSONObject(index)
                                row.getString("review") + " — Dhun: " + row.getString("reply")
                            }.ifEmpty { "No replies yet." }
                        }
                    }
                } catch (error: CancellationException) { throw error }
                catch (_: Exception) { message = "Could not check replies. Please try again." }
                finally { busy = false }
            } }) { Text("Check private replies on this device") }
            OutlinedTextField(name, { name = it.take(60) }, enabled = !busy, label = { Text("Name") }, modifier = Modifier.fillMaxWidth())
            Row { (1..5).forEach { value -> TextButton(enabled = !busy, onClick = { rating = value }, contentPadding = PaddingValues(2.dp), modifier = Modifier.weight(1f)) { Text(if (value <= rating) "★ $value" else "☆ $value") } } }
            OutlinedTextField(review, { review = it.take(1500) }, enabled = !busy, label = { Text("Your review") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(improvement, { improvement = it.take(1500) }, enabled = !busy, label = { Text("What could improve? (optional)") }, modifier = Modifier.fillMaxWidth())
            TextButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${CloudAccounts.URL}/#privacy"))) }) { Text("Privacy") }
            Text(message)
        }
    }, confirmButton = { TextButton(enabled = !busy && name.isNotBlank() && rating > 0 && review.trim().length >= 3, onClick = { scope.launch {
        busy = true; message = "Sending…"
        try {
            withContext(Dispatchers.IO) {
                val data = JSONObject().put("name", name).put("rating", rating).put("review", review).put("improvement", improvement).put("platform", "android").put("version", BuildConfig.VERSION_NAME).put("agree", true)
                messageHttp.newCall(Request.Builder().url("${CloudAccounts.URL}/api/feedback").header("x-dhun-review-replies", "1").post(data.toString().toRequestBody("application/json".toMediaType())).build()).execute().use { response ->
                    check(response.isSuccessful)
                    val token = JSONObject(response.body!!.string()).optString("receipt")
                    if (token.matches(Regex("[A-Za-z0-9_-]{43}"))) {
                        val saved = org.json.JSONArray(receipts.getString("tokens", "[]")).put(token)
                        while (saved.length() > 50) saved.remove(0)
                        receipts.edit().putString("tokens", saved.toString()).apply()
                    }
                }
            }
            onDismiss()
        } catch (error: CancellationException) { throw error } catch (_: Exception) { message = "Could not send feedback. Your text is kept here; please try later." } finally { busy = false }
    } }) { Text(if (busy) "Sending…" else "Agree & send feedback") } }, dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("Not now") } })
}
