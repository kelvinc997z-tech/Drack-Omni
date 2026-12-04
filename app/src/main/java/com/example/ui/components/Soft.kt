package com.example.ui.components

import android.os.Build
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.ui.theme.Drack
import com.example.ui.theme.OnAccent

// Soft UI (neumorphism) primitives matching the web utilities `soft`, `soft-inset` and `tile-accent`
// (web/app/globals.css). Shadows use Paint.setShadowLayer, which hardware-accelerated canvases
// draw from Android 9; older versions fall back to a plain elevation shadow and keep the borders,
// so every boundary still reads without the shadow (WCAG 1.4.11).

/** Shadow sizes on phones: web `--shadow-raise` uses 5px offsets and a 12px blur below 768px. */
enum class SoftDepth(val offset: Dp, val blur: Dp) {
    RAISED(5.dp, 9.dp),
    RAISED_SMALL(3.dp, 6.dp),
    INSET(2.dp, 4.dp),
}

/** True inside a raised panel: soft UI never stacks, so nested panels draw flat with a hairline. */
val LocalInsideRaised = compositionLocalOf { false }

private val ShadowsSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

/** Raised soft shadow pair: light top-left, dark bottom-right. Put it before clip and background. */
fun Modifier.softRaisedShadow(
    corner: Dp,
    fill: Color,
    highlight: Color,
    shade: Color,
    depth: SoftDepth = SoftDepth.RAISED,
): Modifier = if (!ShadowsSupported) {
    shadow(if (depth == SoftDepth.RAISED) 3.dp else 1.5.dp, RoundedCornerShape(corner), clip = false, ambientColor = shade, spotColor = shade)
} else drawWithCache {
    val r = corner.toPx()
    val o = depth.offset.toPx()
    val b = depth.blur.toPx()
    val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = fill.toArgb() }
    onDrawBehind {
        drawIntoCanvas { canvas ->
            val nc = canvas.nativeCanvas
            paint.setShadowLayer(b, -o, -o, highlight.toArgb())
            nc.drawRoundRect(0f, 0f, size.width, size.height, r, r, paint)
            paint.setShadowLayer(b, o, o, shade.toArgb())
            nc.drawRoundRect(0f, 0f, size.width, size.height, r, r, paint)
        }
    }
}

/** Accent shadow for the blue tile and primary buttons: a navy-tinted shadow instead of grey. */
fun Modifier.accentShadow(corner: Dp, fill: Color, highlight: Color, tint: Color): Modifier = if (!ShadowsSupported) {
    shadow(4.dp, RoundedCornerShape(corner), clip = false, ambientColor = tint, spotColor = tint)
} else drawWithCache {
    val r = corner.toPx()
    val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = fill.toArgb() }
    val o = 4.dp.toPx()
    val b = 8.dp.toPx()
    val dy = 8.dp.toPx()
    val blur = 14.dp.toPx()
    onDrawBehind {
        drawIntoCanvas { canvas ->
            val nc = canvas.nativeCanvas
            paint.setShadowLayer(b, -o, -o, highlight.toArgb())
            nc.drawRoundRect(0f, 0f, size.width, size.height, r, r, paint)
            paint.setShadowLayer(blur, o, dy, tint.toArgb())
            nc.drawRoundRect(0f, 0f, size.width, size.height, r, r, paint)
        }
    }
}

/** Inner shadow pair for wells (web `--shadow-inset-sm`). Put it after the background. */
fun Modifier.softInsetShadow(corner: Dp, highlight: Color, shade: Color, depth: SoftDepth = SoftDepth.INSET): Modifier =
    if (!ShadowsSupported) this else drawWithCache {
        val r = corner.toPx()
        val o = depth.offset.toPx()
        val b = depth.blur.toPx()
        val margin = (o + b) * 3
        val clip = android.graphics.Path().apply {
            addRoundRect(0f, 0f, size.width, size.height, r, r, android.graphics.Path.Direction.CW)
        }
        // A frame around the shape whose shadow falls inward through the clip.
        val frame = android.graphics.Path().apply {
            fillType = android.graphics.Path.FillType.EVEN_ODD
            addRect(-margin, -margin, size.width + margin, size.height + margin, android.graphics.Path.Direction.CW)
            addRoundRect(0f, 0f, size.width, size.height, r, r, android.graphics.Path.Direction.CW)
        }
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = shade.copy(alpha = 1f).toArgb() }
        onDrawBehind {
            drawIntoCanvas { canvas ->
                val nc = canvas.nativeCanvas
                nc.save()
                nc.clipPath(clip)
                paint.setShadowLayer(b, o, o, shade.toArgb())
                nc.drawPath(frame, paint)
                paint.setShadowLayer(b, -o, -o, highlight.toArgb())
                nc.drawPath(frame, paint)
                nc.restore()
            }
        }
    }

/** Raised soft surface (web `.soft`): base fill, faint light edge, paired shadows. Flat inside another raised panel. */
fun Modifier.softSurface(corner: Dp, depth: SoftDepth = SoftDepth.RAISED, fill: Color? = null): Modifier = composed {
    val c = Drack.colors
    val shape = RoundedCornerShape(corner)
    val color = fill ?: c.base
    if (LocalInsideRaised.current) {
        Modifier.clip(shape).background(fill ?: Color.Transparent).border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
    } else {
        Modifier
            .softRaisedShadow(corner, color, c.softHighlight, c.softShade, depth)
            .clip(shape)
            .background(color)
            .border(1.dp, c.softEdge, shape)
    }
}

/** Pressed-in well (web `.soft-inset`): inset fill and inner shadows, with an optional outline. */
fun Modifier.softWell(corner: Dp, border: Color? = null, fill: Color? = null): Modifier = composed {
    val c = Drack.colors
    val shape = RoundedCornerShape(corner)
    val base = Modifier.clip(shape).background(fill ?: c.inset).softInsetShadow(corner, c.softHighlight, c.softShade)
    if (border != null) base.border(1.dp, border, shape) else base
}

/** The navy-to-blue gradient used by the accent tile, the login column and the logo. */
@Composable
fun accentBrush(): Brush {
    val c = Drack.colors
    return Brush.linearGradient(listOf(c.accentStart, c.accentEnd))
}

/**
 * The one accent tile per screen (web `.tile-accent`): navy-to-blue gradient, white text, a
 * navy-tinted shadow. Content inside reads [LocalContentColor] as white.
 */
@Composable
fun AccentTile(
    modifier: Modifier = Modifier,
    corner: Dp = 24.dp,
    contentPadding: Dp = 20.dp,
    content: @Composable BoxScope.() -> Unit,
) {
    val c = Drack.colors
    val shape = RoundedCornerShape(corner)
    val tint = if (c.isDark) Color(0x99000000) else Color(0x7317357A)
    Box(
        modifier
            .accentShadow(corner, c.accentEnd, c.softHighlight, tint)
            .clip(shape)
            .background(accentBrush())
            .border(1.dp, Color.White.copy(alpha = 0.18f), shape)
            .padding(contentPadding)
    ) {
        CompositionLocalProvider(LocalContentColor provides OnAccent, LocalInsideRaised provides true) {
            content()
        }
    }
}
