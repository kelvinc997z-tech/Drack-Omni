package com.example.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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

val CardShape = RoundedCornerShape(22.dp)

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
        OrderStatus.UNPAID -> if (dark) Color(0xFF2C2C2E) to Color(0xFFD1D1D6) else Color(0xFFE5E5EA) to Color(0xFF48484A)
        OrderStatus.TO_PROCESS -> if (dark) Color(0xFF3A290E) to Color(0xFFFF9F0A) else Color(0xFFFFF4E0) to Color(0xFFB25000)
        OrderStatus.READY_TO_SHIP -> if (dark) Color(0xFF142B47) to Color(0xFF64B5FF) else Color(0xFFEAF3FF) to Color(0xFF0066CC)
        OrderStatus.SHIPPED -> if (dark) Color(0xFF12303D) to Color(0xFF64D2FF) else Color(0xFFE6F6FC) to Color(0xFF0071A4)
        OrderStatus.COMPLETED -> if (dark) Color(0xFF10331D) to Color(0xFF30D158) else Color(0xFFE5F7EA) to Color(0xFF1E7E34)
        OrderStatus.CANCELLED -> if (dark) Color(0xFF3B1214) to Color(0xFFFF453A) else Color(0xFFFFEBEA) to Color(0xFFD70015)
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

@Composable
fun PillBadge(
    label: String,
    tint: Color,
    container: Color,
    modifier: Modifier = Modifier,
) {
    Text(
        label,
        color = tint,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier
            .background(container, CircleShape)
            .padding(horizontal = 10.dp, vertical = 4.dp)
    )
}

private fun Color.luminanceIsDark(): Boolean = (0.299f * red + 0.587f * green + 0.114f * blue) < 0.5f

/** Apple Inset-Grouped card with hairline border over iOS system grouped background. */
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
        border = BorderStroke(0.5.dp, borderColor.copy(alpha = 0.75f)),
    ) {
        Column(Modifier.padding(contentPadding), verticalArrangement = Arrangement.spacedBy(spacing), content = content)
    }
}

/** Apple-style tinted squircle container for card & metric icons. */
@Composable
fun IconBubble(
    icon: ImageVector,
    modifier: Modifier = Modifier,
    tint: Color = MaterialTheme.colorScheme.primary,
    size: Dp = 36.dp,
    containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
) {
    Box(
        modifier
            .size(size)
            .background(containerColor, RoundedCornerShape(size * 0.3f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(size * 0.52f))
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
                longDate(System.currentTimeMillis()).uppercase(idLocale),
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.6.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.weight(1f)
            )
            actions()
            Avatar(initials)
        }
        Spacer(Modifier.height(8.dp))
        Text(
            title,
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.Bold,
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
            .size(42.dp)
            .background(MaterialTheme.colorScheme.primaryContainer, CircleShape)
            .border(0.5.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f), CircleShape)
            .clearAndSetSemantics { contentDescription = "Akun demo" },
        contentAlignment = Alignment.Center
    ) {
        Text(
            initials,
            color = MaterialTheme.colorScheme.primary,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.Bold,
        )
    }
}

/** 48dp frosted circular header action with subtle hairline border and Apple red badge. */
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
                    if (active) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                    CircleShape
                )
                .border(0.5.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.85f), CircleShape)
        ) {
            Icon(
                icon,
                contentDescription = contentDescription,
                tint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.size(21.dp)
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

/** Apple UISegmentedControl style segmented picker: muted track with an elevated floating thumb. */
@Composable
fun SegmentedPills(
    options: List<PillOption>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = (selectedIndex - 1).coerceAtLeast(0))
    LaunchedEffect(selectedIndex) { listState.animateScrollToItem((selectedIndex - 1).coerceAtLeast(0)) }
    val trackColor = if (dark) scheme.surfaceVariant else Color(0xFFE5E5EA)
    val activeThumbColor = if (dark) Color(0xFF3A3A3C) else scheme.surface

    LazyRow(
        state = listState,
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(trackColor)
            .border(0.5.dp, scheme.outlineVariant.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
            .selectableGroup(),
        contentPadding = PaddingValues(3.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        itemsIndexed(options) { i, opt ->
            val on = i == selectedIndex
            val bgColor by animateColorAsState(
                targetValue = if (on) activeThumbColor else Color.Transparent,
                label = "seg_bg_$i",
            )
            Surface(
                color = bgColor,
                shape = RoundedCornerShape(11.dp),
                shadowElevation = if (on) 2.dp else 0.dp,
            ) {
                Row(
                    Modifier
                        .heightIn(min = 42.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .selectable(selected = on, role = Role.Tab, onClick = { onSelect(i) })
                        .padding(start = 13.dp, end = if (opt.count != null) 8.dp else 13.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        opt.label,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium,
                        color = if (on) scheme.onSurface else scheme.onSurfaceVariant
                    )
                    if (opt.count != null) {
                        Spacer(Modifier.width(6.dp))
                        Text(
                            opt.count.toString(),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (on) scheme.primary else scheme.onSurfaceVariant,
                            modifier = Modifier
                                .background(
                                    if (on) scheme.primary.copy(alpha = 0.12f) else scheme.surface.copy(alpha = 0.6f),
                                    CircleShape
                                )
                                .widthIn(min = 20.dp)
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }
            }
        }
    }
}

/** Apple tinted secondary action pill: soft system blue tint with bold blue label. */
@Composable
fun SoftButton(onClick: () -> Unit, modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    FilledTonalButton(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        modifier = modifier.heightIn(min = 48.dp),
        colors = ButtonDefaults.filledTonalButtonColors(
            containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
            contentColor = MaterialTheme.colorScheme.primary
        ),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
        content = content
    )
}

/** Apple iOS-style rounded filled search bar. */
@Composable
fun SearchField(value: String, onValueChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier) {
    val scheme = MaterialTheme.colorScheme
    val fill = if (isDarkTheme()) scheme.surfaceVariant else Color(0xFFE5E5EA).copy(alpha = 0.8f)
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        placeholder = { Text(placeholder) },
        singleLine = true,
        shape = RoundedCornerShape(14.dp),
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = scheme.onSurfaceVariant) },
        trailingIcon = if (value.isNotEmpty()) {
            { IconButton(onClick = { onValueChange("") }) { Icon(Icons.Rounded.Close, contentDescription = "Hapus pencarian") } }
        } else null,
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = scheme.surface,
            unfocusedContainerColor = fill,
            focusedBorderColor = scheme.primary.copy(alpha = 0.6f),
            unfocusedBorderColor = Color.Transparent,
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
