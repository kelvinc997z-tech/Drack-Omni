package com.example.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class FloatingNotificationTone {
    INFO,
    SUCCESS,
    WARNING,
    AI,
}

data class FloatingNotificationData(
    val id: Long,
    val message: String,
    val tone: FloatingNotificationTone,
    val actionLabel: String? = null,
    val durationMs: Long = 4000L,
    val onAction: (() -> Unit)? = null,
)

@Stable
class FloatingNotificationController {
    private val _current = MutableStateFlow<FloatingNotificationData?>(null)
    val current: StateFlow<FloatingNotificationData?> = _current.asStateFlow()

    fun show(
        message: String,
        tone: FloatingNotificationTone? = null,
        actionLabel: String? = null,
        durationMs: Long = if (actionLabel != null) 6000L else 3600L,
        onAction: (() -> Unit)? = null,
    ) {
        val resolvedTone = tone ?: inferTone(message)
        _current.value = FloatingNotificationData(
            id = System.nanoTime(),
            message = message,
            tone = resolvedTone,
            actionLabel = actionLabel,
            durationMs = durationMs,
            onAction = onAction,
        )
    }

    fun dismiss(id: Long? = null) {
        if (id == null || _current.value?.id == id) {
            _current.value = null
        }
    }

    private fun inferTone(msg: String): FloatingNotificationTone {
        val lower = msg.lowercase()
        return when {
            "menipis" in lower || "gagal" in lower || "peringatan" in lower || "habis" in lower || "error" in lower ->
                FloatingNotificationTone.WARNING
            "ai " in lower || "gemini" in lower || "mapping" in lower ->
                FloatingNotificationTone.AI
            "berhasil" in lower || "tersimpan" in lower || "diterapkan" in lower || "terhubung" in lower ||
                "ditarik" in lower || "diperbarui" in lower || "diproses" in lower || "direset" in lower ->
                FloatingNotificationTone.SUCCESS
            else -> FloatingNotificationTone.INFO
        }
    }
}

@Composable
fun rememberFloatingNotificationController(): FloatingNotificationController =
    remember { FloatingNotificationController() }

@Composable
fun FloatingNotificationHost(
    controller: FloatingNotificationController,
    modifier: Modifier = Modifier,
) {
    val notification by controller.current.collectAsStateWithLifecycle()

    LaunchedEffect(notification?.id) {
        val active = notification ?: return@LaunchedEffect
        delay(active.durationMs)
        controller.dismiss(active.id)
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(horizontal = 16.dp, vertical = 10.dp)
            .zIndex(30f)
            .testTag("app_snackbar_host"),
        contentAlignment = Alignment.TopCenter,
    ) {
        AnimatedVisibility(
            visible = notification != null,
            enter = slideInVertically(
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioLowBouncy,
                    stiffness = Spring.StiffnessMediumLow,
                ),
                initialOffsetY = { -it - 40 },
            ) + fadeIn(),
            exit = slideOutVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMedium),
                targetOffsetY = { -it - 40 },
            ) + fadeOut(),
        ) {
            val data = notification ?: return@AnimatedVisibility
            AnimatedContent(
                targetState = data,
                transitionSpec = {
                    (fadeIn() + slideInVertically { -it / 3 }) togetherWith
                        (fadeOut() + slideOutVertically { -it / 3 })
                },
                label = "floatingNotificationContent",
            ) { active ->
                FloatingNotificationCard(
                    data = active,
                    onDismiss = { controller.dismiss(active.id) },
                )
            }
        }
    }
}

@Composable
private fun FloatingNotificationCard(
    data: FloatingNotificationData,
    onDismiss: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val (accentColor, icon) = when (data.tone) {
        FloatingNotificationTone.WARNING -> warningColor() to Icons.Rounded.WarningAmber
        FloatingNotificationTone.SUCCESS -> successColor() to Icons.Rounded.CheckCircle
        FloatingNotificationTone.AI -> scheme.primary to Icons.Rounded.AutoAwesome
        FloatingNotificationTone.INFO -> scheme.primary to Icons.Rounded.NotificationsActive
    }

    var dragOffsetX by remember(data.id) { mutableFloatStateOf(0f) }
    var dragOffsetY by remember(data.id) { mutableFloatStateOf(0f) }

    Surface(
        shape = RoundedCornerShape(26.dp),
        color = scheme.surface.copy(alpha = 0.96f),
        tonalElevation = 0.dp,
        shadowElevation = 16.dp,
        border = BorderStroke(0.5.dp, accentColor.copy(alpha = 0.35f)),
        modifier = Modifier
            .widthIn(max = 520.dp)
            .fillMaxWidth()
            .offset {
                IntOffset(
                    x = dragOffsetX.roundToInt(),
                    y = dragOffsetY.coerceAtMost(24f).roundToInt(),
                )
            }
            .pointerInput(data.id) {
                detectDragGestures(
                    onDragEnd = {
                        if (abs(dragOffsetX) > 120f || dragOffsetY < -60f) {
                            onDismiss()
                        } else {
                            dragOffsetX = 0f
                            dragOffsetY = 0f
                        }
                    },
                    onDragCancel = {
                        dragOffsetX = 0f
                        dragOffsetY = 0f
                    },
                    onDrag = { change, dragAmount ->
                        change.consume()
                        dragOffsetX += dragAmount.x
                        dragOffsetY += dragAmount.y
                    },
                )
            }
            .testTag("floating_notification_card"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 12.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .background(accentColor.copy(alpha = 0.14f), RoundedCornerShape(11.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = accentColor,
                    modifier = Modifier.size(18.dp),
                )
            }

            Text(
                text = data.message,
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = scheme.onSurface,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )

            val label = data.actionLabel
            val action = data.onAction
            if (label != null && action != null) {
                TextButton(
                    onClick = {
                        action()
                        onDismiss()
                    },
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("floating_notification_action"),
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        color = accentColor,
                    )
                }
            }

            IconButton(
                onClick = onDismiss,
                modifier = Modifier
                    .size(48.dp)
                    .testTag("floating_notification_dismiss"),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Close,
                    contentDescription = "Tutup notifikasi",
                    tint = scheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}
