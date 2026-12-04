package com.example.ui.web

import android.annotation.SuppressLint
import com.example.ui.components.ControlShape
import android.app.Activity
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.util.Log
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri
import com.example.R
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "WebAppScreen"

/** Marker added to the WebView user agent so the web app can tell it runs inside the Android app. */
private const val UA_SUFFIX = " DrackOmniAndroid/1.0"

/**
 * Hosts the Drack Omni web app (Next.js, served at [baseUrl]) in a WebView.
 * Pages on the same host stay in the app; other links open in the browser.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebAppScreen(baseUrl: String, startPath: String, onExit: () -> Unit) {
    val context = LocalContext.current
    val baseHost = remember(baseUrl) { baseUrl.toUri().host }
    var progress by remember { mutableIntStateOf(0) }
    var loadError by remember { mutableStateOf(false) }
    var renderProcessGone by remember { mutableStateOf(false) }
    var webViewKey by remember { mutableIntStateOf(0) }
    var activeWebView by remember { mutableStateOf<WebView?>(null) }

    BackHandler {
        val wv = activeWebView
        if (!renderProcessGone && wv != null && wv.canGoBack()) {
            wv.goBack()
        } else {
            onExit()
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.safeDrawing)
    ) {
        if (!renderProcessGone) {
            key(webViewKey) {
                val destroyed = remember { AtomicBoolean(false) }
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            WebView.setWebContentsDebuggingEnabled(
                                (ctx.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
                            )
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            settings.userAgentString = settings.userAgentString + UA_SUFFIX
                            settings.setSupportZoom(false)

                            CookieManager.getInstance().setAcceptCookie(true)
                            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)

                            // window.print() (shipping labels, picking list) is a no-op in WebView; route it to Android printing.
                            addJavascriptInterface(PrintBridge(ctx, this), "DrackAndroid")

                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                    val uri = request.url
                                    val sameSite = uri.host == baseHost && (uri.scheme == "https" || uri.scheme == "http")
                                    if (sameSite) return false
                                    openExternal(ctx, uri)
                                    return true
                                }

                                override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                                    loadError = false
                                }

                                override fun onPageFinished(view: WebView, url: String?) {
                                    if ((url ?: "").toUri().host == baseHost) {
                                        view.evaluateJavascript(
                                            "window.print=function(){window.DrackAndroid&&window.DrackAndroid.print();};",
                                            null
                                        )
                                    }
                                    CookieManager.getInstance().flush()
                                }

                                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                                    if (request.isForMainFrame) loadError = true
                                }

                                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                                    val crashed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                        detail.didCrash()
                                    } else {
                                        true
                                    }
                                    Log.e(
                                        TAG,
                                        if (crashed) "WebView renderer process crashed"
                                        else "WebView renderer process killed by system"
                                    )
                                    if (destroyed.compareAndSet(false, true)) {
                                        (view.parent as? ViewGroup)?.removeView(view)
                                        view.stopLoading()
                                        view.destroy()
                                    }
                                    if (activeWebView === view) {
                                        activeWebView = null
                                    }
                                    renderProcessGone = true
                                    loadError = true
                                    return true
                                }
                            }

                            webChromeClient = object : WebChromeClient() {
                                override fun onProgressChanged(view: WebView, newProgress: Int) {
                                    progress = newProgress
                                }
                            }

                            // CSV export (Laporan → Export CSV) and other downloads.
                            setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                                startDownload(ctx, url, userAgent, contentDisposition, mimeType)
                            }

                            activeWebView = this
                            loadUrl(baseUrl.trimEnd('/') + startPath)
                        }
                    },
                    onRelease = { view ->
                        CookieManager.getInstance().flush()
                        if (destroyed.compareAndSet(false, true)) {
                            (view.parent as? ViewGroup)?.removeView(view)
                            view.stopLoading()
                            view.destroy()
                        }
                        if (activeWebView === view) {
                            activeWebView = null
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        if (progress in 1..99 && !loadError && !renderProcessGone) {
            LinearProgressIndicator(
                progress = { progress / 100f },
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.TopCenter)
            )
        }

        if (loadError || renderProcessGone) {
            WebErrorScreen(
                title = stringResource(
                    if (renderProcessGone) R.string.webview_crashed_title else R.string.offline_title
                ),
                body = stringResource(
                    if (renderProcessGone) R.string.webview_crashed_body else R.string.offline_body
                ),
                onRetry = {
                    loadError = false
                    progress = 0
                    val wv = activeWebView
                    if (renderProcessGone || wv == null) {
                        renderProcessGone = false
                        webViewKey++
                    } else {
                        wv.reload()
                    }
                },
                onBack = onExit
            )
        }
    }
}

@Composable
private fun WebErrorScreen(
    title: String,
    body: String,
    onRetry: () -> Unit,
    onBack: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onBackground,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = body,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(24.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(
                shape = ControlShape,
                onClick = onBack,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("webview_back_button")
            ) {
                Text(stringResource(R.string.action_back))
            }
            Button(
                shape = ControlShape,
                onClick = onRetry,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("webview_retry_button")
            ) {
                Text(stringResource(R.string.offline_retry))
            }
        }
    }
}

/** JavaScript bridge: lets the web app's print buttons use the Android print dialog (PDF or printer). */
private class PrintBridge(private val context: Context, private val webView: WebView) {
    @JavascriptInterface
    fun print() {
        webView.post {
            val activity = context.findActivity() ?: return@post
            val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
            val title = activity.getString(R.string.app_name)
            printManager.print(title, webView.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
        }
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

private fun openExternal(context: Context, uri: Uri) {
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(context, R.string.error_open_link, Toast.LENGTH_SHORT).show()
    }
}

private fun startDownload(context: Context, url: String, userAgent: String?, contentDisposition: String?, mimeType: String?) {
    val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
    val request = DownloadManager.Request(url.toUri()).apply {
        // The export needs the logged-in session cookie.
        CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }
        userAgent?.let { addRequestHeader("User-Agent", it) }
        mimeType?.let { setMimeType(it) }
        setTitle(fileName)
        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
        } else {
            // Android 8–9: app folder avoids asking for storage permission.
            setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, fileName)
        }
    }
    val downloadManager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    downloadManager.enqueue(request)
    Toast.makeText(context, context.getString(R.string.download_started, fileName), Toast.LENGTH_SHORT).show()
}
