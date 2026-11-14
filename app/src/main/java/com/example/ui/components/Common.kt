package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.example.ui.theme.JetBrainsMonoFontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.Channel
import com.example.data.OrderStatus
import com.example.ui.theme.SuccessDark
import com.example.ui.theme.SuccessLight
import com.example.ui.theme.WarningDark
import com.example.ui.theme.WarningLight
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val idLocale: Locale = Locale.forLanguageTag("id-ID")
private val rupiahFormat = NumberFormat.getCurrencyInstance(idLocale).apply { maximumFractionDigits = 0 }
private val numberFormat = NumberFormat.getIntegerInstance(idLocale)

fun rupiah(v: Long): String = rupiahFormat.format(v)
fun number(v: Int): String = numberFormat.format(v)
fun dateTime(ms: Long): String = SimpleDateFormat("dd MMM, HH:mm", idLocale).format(Date(ms))
fun longDate(ms: Long): String = SimpleDateFormat("EEEE, d MMMM", idLocale).format(Date(ms))

val CardShape = RoundedCornerShape(20.dp)

/** Extra bottom padding screens add so the last item clears the floating bottom bar. */
val LocalBottomBarInset = compositionLocalOf { 0.dp }

@Composable
fun screenPadding(top: Dp = 8.dp): PaddingValues =
    PaddingValues(start = 16.dp, end = 16.dp, top = top, bottom = 24.dp + LocalBottomBarInset.current)

@Composable
fun isDarkTheme(): Boolean = MaterialTheme.colorScheme.background.luminanceIsDark()

@Composable
fun warningColor(): Color = if (isDarkTheme()) WarningDark else WarningLight

@Composable
fun successColor(): Color = if (isDarkTheme()) SuccessDark else SuccessLight

/** Channel mark color; TikTok's near-black becomes light in dark mode so it stays visible. */
@Composable
fun channelColor(channel: Channel): Color =
    if (channel == Channel.TIKTOK && MaterialTheme.colorScheme.background.luminanceIsDark()) Color(0xFFE6E8EC)
    else Color(channel.color)

@Composable
fun ChannelBadge(channel: Channel, modifier: Modifier = Modifier) {
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(10.dp)
                .background(channelColor(channel), CircleShape)
        )
        Spacer(Modifier.width(6.dp))
        Text(channel.label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
fun StatusBadge(status: OrderStatus) {
    val dark = isDarkTheme()
    val (bg, fg) = when (status) {
        OrderStatus.UNPAID -> if (dark) Color(0xFF243049) to Color(0xFFC9D2E3) else Color(0xFFEEF1F6) to Color(0xFF3A4556)
        OrderStatus.TO_PROCESS -> if (dark) Color(0xFF382A0F) to Color(0xFFEDB052) else Color(0xFFFDF1DC) to Color(0xFF8A5300)
        OrderStatus.READY_TO_SHIP -> if (dark) Color(0xFF1C2B55) to Color(0xFFB4CBFF) else Color(0xFFEFF4FF) to Color(0xFF1D4ED8)
        OrderStatus.SHIPPED -> if (dark) Color(0xFF0E2C38) to Color(0xFF5BC0E3) else Color(0xFFE3F3F9) to Color(0xFF0D6A8A)
        OrderStatus.COMPLETED -> if (dark) Color(0xFF10301F) to Color(0xFF4CC587) else Color(0xFFE4F5EB) to Color(0xFF12784A)
        OrderStatus.CANCELLED -> if (dark) Color(0xFF3D1815) to Color(0xFFF28B80) else Color(0xFFFDEDEB) to Color(0xFFB42318)
    }
    Text(
        status.label,
        color = fg,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier
            .background(bg, CircleShape)
            .padding(horizontal = 10.dp, vertical = 4.dp)
    )
}

private fun Color.luminanceIsDark(): Boolean = (0.299f * red + 0.587f * green + 0.114f * blue) < 0.5f

/** Large white card with a hairline border, the base surface of every screen. */
@Composable
fun AppCard(
    modifier: Modifier = Modifier,
    containerColor: Color = MaterialTheme.colorScheme.surface,
    borderColor: Color = MaterialTheme.colorScheme.outlineVariant,
    contentPadding: PaddingValues = PaddingValues(18.dp),
    spacing: Dp = 10.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(
        modifier = modifier,
        shape = CardShape,
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
    ) {
        Column(Modifier.padding(contentPadding), verticalArrangement = Arrangement.spacedBy(spacing), content = content)
    }
}

/** Round tinted container for an icon in a card. */
@Composable
fun IconBubble(icon: ImageVector, modifier: Modifier = Modifier, tint: Color = MaterialTheme.colorScheme.primary, size: Dp = 36.dp) {
    Box(
        modifier
            .size(size)
            .background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(size * 0.5f))
    }
}

@Composable
fun StatCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    hint: String? = null,
    valueColor: Color? = null,
    icon: ImageVector? = null,
) {
    AppCard(modifier = modifier, contentPadding = PaddingValues(16.dp), spacing = 0.dp) {
        if (icon != null) {
            IconBubble(icon)
            Spacer(Modifier.height(12.dp))
        }
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(4.dp))
        Text(
            value,
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.SemiBold,
            color = valueColor ?: MaterialTheme.colorScheme.onSurface,
            maxLines = 1
        )
        if (hint != null) {
            Spacer(Modifier.height(2.dp))
            Text(hint, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun SectionCard(
    title: String,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    AppCard(modifier = modifier.fillMaxWidth(), spacing = 12.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                title,
                style = MaterialTheme.typography.titleSmall,
                modifier = Modifier.weight(1f).semantics { heading() }
            )
            trailing?.invoke()
        }
        content()
    }
}

/**
 * Screen header: date line with round actions and avatar, then a large light title and muted subtitle.
 */
@Composable
fun ScreenHeader(
    title: String,
    subtitle: String?,
    modifier: Modifier = Modifier,
    initials: String = "DM",
    actions: @Composable RowScope.() -> Unit = {},
) {
    Column(modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                longDate(System.currentTimeMillis()),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.weight(1f)
            )
            actions()
            Avatar(initials)
        }
        Spacer(Modifier.height(10.dp))
        Text(
            title,
            style = MaterialTheme.typography.headlineLarge,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.semantics { heading() }
        )
        if (subtitle != null) {
            Spacer(Modifier.height(4.dp))
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun Avatar(initials: String, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(44.dp)
            .background(MaterialTheme.colorScheme.primary, CircleShape)
            .clearAndSetSemantics { contentDescription = "Akun demo" },
        contentAlignment = Alignment.Center
    ) {
        Text(initials, color = MaterialTheme.colorScheme.onPrimary, style = MaterialTheme.typography.labelLarge)
    }
}

/** 48dp round header action on a white surface, with an optional count badge. */
@Composable
fun HeaderIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    badge: Int? = null,
    active: Boolean = false,
) {
    Box {
        IconButton(
            onClick = onClick,
            modifier = Modifier
                .size(48.dp)
                .background(
                    if (active) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                    CircleShape
                )
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape)
        ) {
            Icon(
                icon,
                contentDescription = contentDescription,
                tint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.size(22.dp)
            )
        }
        if (badge != null && badge > 0) {
            Text(
                if (badge > 99) "99+" else badge.toString(),
                color = MaterialTheme.colorScheme.onError,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .background(MaterialTheme.colorScheme.error, CircleShape)
                    .widthIn(min = 18.dp)
                    .padding(horizontal = 5.dp, vertical = 1.dp)
                    .clearAndSetSemantics { }
            )
        }
    }
}

data class PillOption(val label: String, val count: Int? = null)

/** Segmented pill filter: white track, the active pill filled primary with a count badge. */
@Composable
fun SegmentedPills(
    options: List<PillOption>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    // Open with the active pill in view (it can sit past the screen edge), and follow later changes.
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = (selectedIndex - 1).coerceAtLeast(0))
    LaunchedEffect(selectedIndex) { listState.animateScrollToItem((selectedIndex - 1).coerceAtLeast(0)) }
    LazyRow(
        state = listState,
        modifier = modifier
            .clip(CircleShape)
            .background(scheme.surface)
            .border(1.dp, scheme.outlineVariant, CircleShape)
            .selectableGroup(),
        contentPadding = PaddingValues(4.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        itemsIndexed(options) { i, opt ->
            val on = i == selectedIndex
            Row(
                Modifier
                    .heightIn(min = 44.dp)
                    .clip(CircleShape)
                    .background(if (on) scheme.primary else Color.Transparent)
                    .selectable(selected = on, role = Role.Tab, onClick = { onSelect(i) })
                    .padding(start = 14.dp, end = if (opt.count != null) 8.dp else 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    opt.label,
                    style = MaterialTheme.typography.labelLarge,
                    color = if (on) scheme.onPrimary else scheme.onSurfaceVariant
                )
                if (opt.count != null) {
                    Spacer(Modifier.width(6.dp))
                    Text(
                        opt.count.toString(),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (on) scheme.primary else scheme.onSurfaceVariant,
                        modifier = Modifier
                            .background(if (on) scheme.onPrimary else scheme.surfaceVariant, CircleShape)
                            .widthIn(min = 22.dp)
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }
        }
    }
}

/** Soft pill secondary button: tinted blue background, blue label. */
@Composable
fun SoftButton(onClick: () -> Unit, modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier.heightIn(min = 48.dp),
        colors = ButtonDefaults.filledTonalButtonColors(
            containerColor = MaterialTheme.colorScheme.primaryContainer,
            contentColor = MaterialTheme.colorScheme.onPrimaryContainer
        ),
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
        content = content
    )
}

/** Pill search field shown under a header when its search action is on. */
@Composable
fun SearchField(value: String, onValueChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        placeholder = { Text(placeholder) },
        singleLine = true,
        shape = CircleShape,
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
        trailingIcon = if (value.isNotEmpty()) {
            { IconButton(onClick = { onValueChange("") }) { Icon(Icons.Rounded.Close, contentDescription = "Hapus pencarian") } }
        } else null,
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = MaterialTheme.colorScheme.surface,
            unfocusedContainerColor = MaterialTheme.colorScheme.surface,
            unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = modifier.fillMaxWidth()
    )
}

/** Identifiers (order no., SKU, resi) in monospace, like the web app's .code style. */
@Composable
fun CodeText(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier,
        fontFamily = JetBrainsMonoFontFamily,
        fontSize = 12.sp,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
}
