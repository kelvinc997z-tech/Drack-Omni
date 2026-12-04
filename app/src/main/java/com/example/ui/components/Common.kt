package com.example.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.Image
import androidx.compose.ui.platform.testTag
import com.example.R
import com.example.data.Channel
import com.example.data.OrderStatus
import com.example.ui.theme.CodeFontFamily
import com.example.ui.theme.Drack
import com.example.ui.theme.EyebrowStyle
import com.example.ui.theme.OnAccent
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

/** Panels (web `.card`, radius lg 20). */
val CardShape = RoundedCornerShape(20.dp)

/** Bento tiles, dialogs and sheets (radius xl 24). */
val TileShape = RoundedCornerShape(24.dp)

/** Buttons, inputs, segmented control (radius md 12). No pills. */
val ControlShape = RoundedCornerShape(12.dp)

/** Status and count tags (radius sm 6). */
val TagShape = RoundedCornerShape(6.dp)

/** Extra bottom padding screens add so the last item clears the bottom bar. */
val LocalBottomBarInset = compositionLocalOf { 0.dp }

@Composable
fun screenPadding(top: Dp = 8.dp): PaddingValues =
    PaddingValues(start = 16.dp, end = 16.dp, top = top, bottom = 24.dp + LocalBottomBarInset.current)

@Composable
fun isDarkTheme(): Boolean = Drack.colors.isDark

@Composable
fun warningColor(): Color = Drack.colors.warning

@Composable
fun successColor(): Color = Drack.colors.success

/** Semantic tones from the web design system: each has a solid text color and a soft tint. */
enum class Tone { NEUTRAL, PRIMARY, WARNING, SUCCESS, DANGER, INFO }

@Composable
fun toneColors(tone: Tone): Pair<Color, Color> {
    val c = Drack.colors
    val scheme = MaterialTheme.colorScheme
    return when (tone) {
        Tone.NEUTRAL -> scheme.secondary to c.surface3
        Tone.PRIMARY -> scheme.primary to scheme.primaryContainer
        Tone.WARNING -> c.warning to c.warningSoft
        Tone.SUCCESS -> c.success to c.successSoft
        Tone.DANGER -> c.danger to c.dangerSoft
        Tone.INFO -> c.info to c.infoSoft
    }
}

/** Status tag (web `.tag`): square-cornered, tone text on its soft tint. The label carries the meaning. */
@Composable
fun ToneBadge(label: String, tone: Tone, modifier: Modifier = Modifier) {
    val (fg, bg) = toneColors(tone)
    Text(
        label,
        color = fg,
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.SemiBold,
        maxLines = 1,
        modifier = modifier
            .background(bg, TagShape)
            .padding(horizontal = 8.dp, vertical = 2.dp)
    )
}

fun statusTone(status: OrderStatus): Tone = when (status) {
    OrderStatus.UNPAID -> Tone.NEUTRAL
    OrderStatus.TO_PROCESS -> Tone.WARNING
    OrderStatus.READY_TO_SHIP -> Tone.PRIMARY
    OrderStatus.SHIPPED -> Tone.INFO
    OrderStatus.COMPLETED -> Tone.SUCCESS
    OrderStatus.CANCELLED -> Tone.DANGER
}

@Composable
fun manualChannelColor(): Color = Drack.colors.manual

/** Square channel mark next to a label (manual and POS orders use the neutral slate mark). */
@Composable
fun ChannelMark(color: Color, label: String, modifier: Modifier = Modifier) {
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).background(color, RoundedCornerShape(2.dp)))
        Spacer(Modifier.width(6.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
    }
}

/** True at large accessibility font sizes (130%+), where side-by-side layouts switch to stacked ones. */
@Composable
fun isLargeFont(): Boolean = LocalDensity.current.fontScale >= 1.3f

/** Text size that ignores the font-scale setting, for text inside fixed-size marks (avatar, count tags). */
@Composable
fun fixedSp(value: Float): TextUnit = with(LocalDensity.current) { (value / fontScale).sp }

/** Text size that follows the font-scale setting up to [maxScale], for labels in fixed-height bars. */
@Composable
fun cappedSp(value: Float, maxScale: Float = 1.3f): TextUnit =
    with(LocalDensity.current) { (value * fontScale.coerceAtMost(maxScale) / fontScale).sp }

/** Two tiles side by side with equal height; stacked at large font sizes so values never clip. */
@Composable
fun TwoUp(first: @Composable (Modifier) -> Unit, second: @Composable (Modifier) -> Unit) {
    if (isLargeFont()) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            first(Modifier.fillMaxWidth())
            second(Modifier.fillMaxWidth())
        }
    } else {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
            first(Modifier.weight(1f).fillMaxHeight())
            second(Modifier.weight(1f).fillMaxHeight())
        }
    }
}

/** One-line figure (money, counts) that shrinks to fit instead of being cut off. */
@Composable
fun FitText(text: String, style: TextStyle, color: Color, modifier: Modifier = Modifier, minSize: TextUnit = 11.sp) {
    BasicText(
        text,
        modifier = modifier,
        style = style.copy(color = color),
        maxLines = 1,
        softWrap = false,
        autoSize = TextAutoSize.StepBased(minFontSize = minSize, maxFontSize = style.fontSize, stepSize = 0.5.sp)
    )
}

/** Empty or no-result state inside a card: icon, short title, what to do next, optional action. */
@Composable
fun EmptyState(
    icon: ImageVector,
    title: String,
    body: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    AppCard(modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 20.dp, vertical = 28.dp), spacing = 0.dp) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            IconBubble(icon, size = 48.dp)
            Spacer(Modifier.height(12.dp))
            Text(title, style = MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center)
            Spacer(Modifier.height(4.dp))
            Text(
                body,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            if (actionLabel != null && onAction != null) {
                Spacer(Modifier.height(16.dp))
                SoftButton(onClick = onAction) { Text(actionLabel) }
            }
        }
    }
}

/** Channel mark colour from the web tokens (TikTok's near-black turns light in dark mode). */
@Composable
fun channelColor(channel: Channel): Color {
    val c = Drack.colors
    return when (channel) {
        Channel.SHOPEE -> c.shopee
        Channel.TIKTOK -> c.tiktok
        Channel.TOKOPEDIA -> c.tokopedia
    }
}

@Composable
fun ChannelBadge(channel: Channel, modifier: Modifier = Modifier) {
    ChannelMark(channelColor(channel), channel.label, modifier)
}

@Composable
fun StatusBadge(status: OrderStatus) {
    ToneBadge(status.label, statusTone(status))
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
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier
            .background(container, TagShape)
            .padding(horizontal = 8.dp, vertical = 2.dp)
    )
}

/**
 * Panel (web `.card`): raised soft surface on the base colour, 20dp radius. A panel inside another
 * panel draws flat with a hairline (soft UI never stacks). A custom [containerColor] keeps the
 * shadow; a custom [borderColor] replaces the faint light edge.
 */
@Composable
fun AppCard(
    modifier: Modifier = Modifier,
    containerColor: Color = MaterialTheme.colorScheme.surface,
    borderColor: Color? = null,
    contentPadding: PaddingValues = PaddingValues(20.dp),
    spacing: Dp = 12.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    val base = Drack.colors.base
    val fill = containerColor.compositeOver(base)
    val nested = LocalInsideRaised.current
    var m = modifier.softSurface(20.dp, fill = if (fill == base && nested) null else fill)
    if (borderColor != null) m = m.border(1.dp, borderColor, CardShape)
    Column(m.padding(contentPadding), verticalArrangement = Arrangement.spacedBy(spacing)) {
        CompositionLocalProvider(LocalInsideRaised provides true) { content() }
    }
}

/** Icon chip (web `.chip`): an icon in a small pressed-in circle. A custom [containerColor] draws flat. */
@Composable
fun IconBubble(
    icon: ImageVector,
    modifier: Modifier = Modifier,
    tint: Color = MaterialTheme.colorScheme.primary,
    size: Dp = 40.dp,
    containerColor: Color? = null,
) {
    val onAccent = LocalContentColor.current == OnAccent
    val chip = when {
        containerColor != null -> modifier.size(size).background(containerColor, CircleShape)
        onAccent -> modifier.size(size).background(Color.White.copy(alpha = 0.12f), CircleShape)
        else -> modifier.size(size).softWell(size / 2)
    }
    Box(chip, contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = if (onAccent) OnAccent else tint, modifier = Modifier.size(size * 0.5f))
    }
}

/** Figure tile (web `Stat`): small uppercase label, the figure, and a note under it. */
@Composable
fun StatCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    hint: String? = null,
    valueColor: Color? = null,
    icon: ImageVector? = null,
    onClick: (() -> Unit)? = null,
) {
    val m = if (onClick != null) modifier.clip(TileShape).clickable(onClickLabel = "Buka $label", onClick = onClick) else modifier
    Column(m.softSurface(24.dp).padding(horizontal = 18.dp, vertical = 16.dp)) {
        CompositionLocalProvider(LocalInsideRaised provides true) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Eyebrow(label, Modifier.weight(1f))
                if (icon != null) {
                    Spacer(Modifier.width(8.dp))
                    IconBubble(icon, size = 36.dp)
                }
            }
            Spacer(Modifier.height(6.dp))
            FitText(
                value,
                style = MaterialTheme.typography.headlineSmall.copy(fontSize = 26.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold),
                color = valueColor ?: MaterialTheme.colorScheme.onSurface,
                minSize = 15.sp,
            )
            if (hint != null) {
                Spacer(Modifier.height(4.dp))
                Text(hint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** Column or figure label (web `.eyebrow`): 12sp semibold, uppercase, lightly tracked. */
@Composable
fun Eyebrow(text: String, modifier: Modifier = Modifier, color: Color = MaterialTheme.colorScheme.onSurfaceVariant) {
    Text(text.uppercase(idLocale), style = EyebrowStyle, color = color, modifier = modifier, maxLines = 2, overflow = TextOverflow.Ellipsis)
}

/** Tile with a heading row (web `Section`): title, optional chip or action on the right, then content. */
@Composable
fun SectionCard(
    title: String,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    AppCard(modifier = modifier.fillMaxWidth(), spacing = 14.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                title,
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.weight(1f).semantics { heading() }
            )
            trailing?.invoke()
        }
        content()
    }
}

/** Brand mark from web/public/logo.svg: three lines feeding a "D" on a navy-to-blue rounded square. */
@Composable
fun LogoMark(modifier: Modifier = Modifier, size: Dp = 36.dp, contentDescription: String? = null) {
    Image(
        painter = painterResource(R.drawable.ic_drack_logo),
        contentDescription = contentDescription,
        modifier = modifier.size(size),
    )
}

/**
 * Screen header like the web top bar and page title: logo, wordmark and date with round actions
 * and the avatar, then the page title (26sp bold) and a one-line subtitle.
 */
@Composable
fun ScreenHeader(
    title: String,
    subtitle: String?,
    modifier: Modifier = Modifier,
    initials: String = LocalUserInitials.current,
    actions: @Composable RowScope.() -> Unit = {},
) {
    Column(modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LogoMark(size = 36.dp)
            Column(Modifier.weight(1f).padding(start = 2.dp)) {
                Text(
                    "Drack Omni",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                )
                Text(
                    longDate(System.currentTimeMillis()).replaceFirstChar { it.uppercase(idLocale) },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            actions()
            Avatar(initials)
        }
        Spacer(Modifier.height(18.dp))
        Text(
            title,
            style = MaterialTheme.typography.headlineMedium,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.semantics { heading() }
        )
        if (subtitle != null) {
            Spacer(Modifier.height(4.dp))
            Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Initials of the signed-in user, shown in every screen header avatar. */
val LocalUserInitials = compositionLocalOf { "DO" }

/** Account avatar: initials on the navy-to-blue brand gradient. */
@Composable
fun Avatar(initials: String, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(44.dp)
            .clip(CircleShape)
            .background(accentBrush())
            .clearAndSetSemantics { contentDescription = "Akun $initials" },
        contentAlignment = Alignment.Center
    ) {
        Text(
            initials,
            color = OnAccent,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
            fontSize = fixedSp(15f),
        )
    }
}

/** Square count tag (web: a count tag with the number, no bubble or ring). */
@Composable
fun CountTag(count: Int, modifier: Modifier = Modifier, container: Color = MaterialTheme.colorScheme.error, content: Color = MaterialTheme.colorScheme.onError) {
    Text(
        if (count > 99) "99+" else count.toString(),
        color = content,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.Bold,
        fontSize = fixedSp(11f),
        lineHeight = fixedSp(15f),
        textAlign = TextAlign.Center,
        modifier = modifier
            .background(container, TagShape)
            .widthIn(min = 18.dp)
            .padding(horizontal = 4.dp, vertical = 1.dp)
            .clearAndSetSemantics { }
    )
}

/** 48dp round header action (web `.icon-btn`): raised on the base, pressed in when active, count tag. */
@Composable
fun HeaderIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    badge: Int? = null,
    active: Boolean = false,
) {
    Box {
        val face = if (active) Modifier.softWell(24.dp) else Modifier.softSurface(24.dp, SoftDepth.RAISED_SMALL)
        IconButton(onClick = onClick, modifier = Modifier.size(48.dp).then(face)) {
            Icon(
                icon,
                contentDescription = contentDescription,
                tint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.secondary,
                modifier = Modifier.size(20.dp)
            )
        }
        if (badge != null && badge > 0) {
            CountTag(badge, Modifier.align(Alignment.TopEnd))
        }
    }
}

data class PillOption(val label: String, val count: Int? = null)

/**
 * Segmented control (web `.seg`): a raised bar with a 1dp outline; the selected item is pressed in,
 * blue and bold, with its count beside the label. Scrolls sideways when it does not fit.
 */
@Composable
fun SegmentedPills(
    options: List<PillOption>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    // At large font sizes a single item can fill the row, so lead with the active one instead of its neighbour.
    val lead = if (isLargeFont()) 0 else 1
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = (selectedIndex - lead).coerceAtLeast(0))
    LaunchedEffect(selectedIndex, lead) { listState.animateScrollToItem((selectedIndex - lead).coerceAtLeast(0)) }

    LazyRow(
        state = listState,
        modifier = modifier
            .softSurface(12.dp, SoftDepth.RAISED_SMALL)
            .border(1.dp, scheme.outline, ControlShape)
            .selectableGroup(),
        contentPadding = PaddingValues(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        itemsIndexed(options) { i, opt ->
            SegItem(
                label = opt.label,
                count = opt.count,
                selected = i == selectedIndex,
                onClick = { onSelect(i) },
            )
        }
    }
}

/**
 * One section tab for [SoftTabs]. [alert] adds a danger count tag (e.g. listings not mapped yet);
 * [marker] adds a small warning mark (e.g. audit due). [alertDescription] is read by TalkBack.
 */
data class SoftTab(
    val label: String,
    val count: Int? = null,
    val alert: Int = 0,
    val marker: Boolean = false,
    val alertDescription: String = "",
    val testTag: String? = null,
)

/** Equal-width section tabs in the web `.seg` style (no icons, current tab pressed in). */
@Composable
fun SoftTabs(
    tabs: List<SoftTab>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .softSurface(12.dp, SoftDepth.RAISED_SMALL)
            .border(1.dp, MaterialTheme.colorScheme.outline, ControlShape)
            .padding(4.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        tabs.forEachIndexed { i, tab ->
            SegItem(
                label = tab.label,
                count = tab.count,
                alert = tab.alert,
                marker = tab.marker,
                alertDescription = tab.alertDescription,
                selected = i == selectedIndex,
                onClick = { onSelect(i) },
                modifier = Modifier.weight(1f).let { m -> tab.testTag?.let { m.testTag(it) } ?: m },
                center = true,
            )
        }
    }
}

@Composable
private fun SegItem(
    label: String,
    count: Int?,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    alert: Int = 0,
    marker: Boolean = false,
    alertDescription: String = "",
    center: Boolean = false,
) {
    val scheme = MaterialTheme.colorScheme
    val text by animateColorAsState(if (selected) scheme.primary else scheme.secondary, label = "seg_text")
    val face = if (selected) Modifier.softWell(9.dp) else Modifier.clip(RoundedCornerShape(9.dp))
    val description = buildString {
        append(label)
        if (count != null) append(", ").append(count)
        if (alert > 0 && alertDescription.isNotBlank()) append(", ").append(alert).append(' ').append(alertDescription)
        if (marker && alertDescription.isNotBlank()) append(", ").append(alertDescription)
    }
    Row(
        modifier
            .heightIn(min = 48.dp)
            .then(face)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = description }
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = if (center) Arrangement.Center else Arrangement.Start,
    ) {
        Text(
            label,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = text,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.clearAndSetSemantics { },
        )
        if (count != null) {
            Spacer(Modifier.width(6.dp))
            Text(
                number(count),
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = if (selected) scheme.primary else scheme.onSurfaceVariant,
                maxLines = 1,
                modifier = Modifier.clearAndSetSemantics { },
            )
        }
        if (alert > 0) {
            Spacer(Modifier.width(6.dp))
            CountTag(alert)
        }
        if (marker) {
            Spacer(Modifier.width(6.dp))
            Box(Modifier.size(8.dp).background(Drack.colors.warning, RoundedCornerShape(2.dp)))
        }
    }
}

/** Quiet blue outlined action (web `.btn-soft`): base fill, blue outline and text, small raise. */
@Composable
fun SoftButton(onClick: () -> Unit, modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) {
    val scheme = MaterialTheme.colorScheme
    OutlinedButton(
        onClick = onClick,
        shape = ControlShape,
        modifier = modifier.heightIn(min = 48.dp).softSurface(12.dp, SoftDepth.RAISED_SMALL),
        border = androidx.compose.foundation.BorderStroke(1.dp, scheme.primary.copy(alpha = 0.7f)),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = Color.Transparent,
            contentColor = scheme.primary
        ),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
        content = content
    )
}

/** Search field as an inset well with a 1dp outline (web `.input`). */
@Composable
fun SearchField(value: String, onValueChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier) {
    val scheme = MaterialTheme.colorScheme
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        placeholder = { Text(placeholder) },
        singleLine = true,
        shape = ControlShape,
        textStyle = MaterialTheme.typography.bodyLarge,
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = scheme.onSurfaceVariant) },
        trailingIcon = if (value.isNotEmpty()) {
            { IconButton(onClick = { onValueChange("") }) { Icon(Icons.Rounded.Close, contentDescription = "Hapus pencarian") } }
        } else null,
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = Color.Transparent,
            unfocusedContainerColor = Color.Transparent,
            focusedBorderColor = scheme.primary,
            unfocusedBorderColor = scheme.outline,
        ),
        modifier = modifier.fillMaxWidth().softWell(12.dp)
    )
}

/** Identifiers (order no., SKU, resi) in Atkinson Hyperlegible Mono, like the web app's `.code`. */
@Composable
fun CodeText(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier,
        fontFamily = CodeFontFamily,
        fontSize = 13.sp,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
}
