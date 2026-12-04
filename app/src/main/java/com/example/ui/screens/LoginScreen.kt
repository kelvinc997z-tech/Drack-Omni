package com.example.ui.screens

import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.example.ui.components.AccentTile
import com.example.ui.components.LogoMark
import com.example.ui.theme.Drack
import com.example.ui.theme.OnAccent
import com.example.ui.theme.OnAccentMuted
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import com.example.auth.attemptAutoSignIn
import com.example.auth.onGoogleSignInClicked
import com.example.data.Channel
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge

@Composable
fun LoginScreen(onAuthSuccess: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var isLoading by remember { mutableStateOf(false) }
    var isCheckingSilent by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        attemptAutoSignIn(
            context = context,
            credentialManager = credentialManager,
            onAuthSuccess = {
                isCheckingSilent = false
                onAuthSuccess()
            },
            onUnauthenticated = {
                isCheckingSilent = false
            },
            scope = scope,
        )
    }

    val scheme = MaterialTheme.colorScheme
    val year = remember { java.util.Calendar.getInstance().get(java.util.Calendar.YEAR) }
    Box(
        Modifier
            .fillMaxSize()
            .background(scheme.background)
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 20.dp),
        contentAlignment = Alignment.TopCenter
    ) {
        Column(Modifier.widthIn(max = 440.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            // Navy-to-blue brand column from the web login, as a tile on phones.
            AccentTile(Modifier.fillMaxWidth(), contentPadding = 24.dp) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        LogoMark(
                            size = 52.dp,
                            modifier = Modifier.border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(13.dp)),
                        )
                        Spacer(Modifier.width(14.dp))
                        Column {
                            Text("Drack Omni", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = OnAccent)
                            Text("ERP omnichannel", style = MaterialTheme.typography.bodySmall, color = OnAccentMuted)
                        }
                    }
                    Spacer(Modifier.height(24.dp))
                    Text(
                        "Pesanan dan stok Shopee, TikTok Shop dan Tokopedia dalam satu tempat.",
                        style = MaterialTheme.typography.headlineSmall,
                        color = OnAccent,
                    )
                    Spacer(Modifier.height(16.dp))
                    listOf(
                        "Stok dipesan saat pesanan dibayar, berkurang saat diserahkan ke kurir.",
                        "Stok di marketplace ikut stok fisik secara otomatis.",
                        "Data tersimpan per akun Google di Cloud Firestore.",
                    ).forEach { line ->
                        HorizontalDivider(color = Color.White.copy(alpha = 0.22f))
                        Text(line, style = MaterialTheme.typography.bodyMedium, color = OnAccentMuted, modifier = Modifier.padding(vertical = 10.dp))
                    }
                }
            }

            AppCard(contentPadding = PaddingValues(20.dp), spacing = 14.dp) {
                Text("Masuk", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
                Text(
                    "Gunakan akun Google Anda. Data demo bawaan langsung bisa dicoba.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = scheme.onSurfaceVariant,
                )

                error?.let { errMsg ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .background(Drack.colors.dangerSoft, RoundedCornerShape(12.dp))
                            .padding(12.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = Drack.colors.danger, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(errMsg, color = Drack.colors.danger, style = MaterialTheme.typography.bodySmall)
                    }
                }

                Button(
                    onClick = {
                        error = null
                        isLoading = true
                        onGoogleSignInClicked(
                            context = context,
                            credentialManager = credentialManager,
                            onAuthSuccess = {
                                isLoading = false
                                onAuthSuccess()
                            },
                            onAuthError = { msg ->
                                isLoading = false
                                error = msg
                            },
                            scope = scope,
                            onAuthCancelled = {
                                isLoading = false
                            },
                        )
                    },
                    enabled = !isLoading,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 52.dp)
                        .testTag("google_sign_in_button")
                ) {
                    if (isLoading || isCheckingSilent) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = scheme.onPrimary,
                            strokeWidth = 2.dp,
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(if (isCheckingSilent) "Memeriksa sesi Google" else "Menghubungkan ke Google")
                    } else {
                        Icon(
                            Icons.Rounded.AccountCircle,
                            contentDescription = null,
                            modifier = Modifier.size(20.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Masuk dengan Google")
                    }
                }
                Row(verticalAlignment = Alignment.Top) {
                    Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "Data tiap akun terpisah oleh aturan keamanan Firestore.",
                        style = MaterialTheme.typography.bodySmall,
                        color = scheme.onSurfaceVariant
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.padding(horizontal = 4.dp)) {
                Channel.entries.forEach { ChannelBadge(it) }
            }
            Text(
                "© $year PT Drack Things Indonesia",
                style = MaterialTheme.typography.bodySmall,
                color = scheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 4.dp),
            )
        }
    }
}
