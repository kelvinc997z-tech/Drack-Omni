package com.example.ui.theme

import android.content.Context
import android.content.SharedPreferences
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.edit

// Material roles mapped onto the web tokens. Page, cards, sheets and bars share the one base
// colour; surfaceVariant is the inset well; outline is the 3:1 control border.
private val LightColorScheme = lightColorScheme(
    primary = Primary,
    onPrimary = OnPrimary,
    primaryContainer = PrimarySoft,
    onPrimaryContainer = Primary,
    inversePrimary = PrimaryDark,
    secondary = NeutralStrongLight,
    onSecondary = White,
    secondaryContainer = Surface2Light,
    onSecondaryContainer = NeutralStrongLight,
    tertiary = PrimaryPressed,
    onTertiary = White,
    tertiaryContainer = PrimarySoft,
    onTertiaryContainer = PrimaryPressed,
    background = BaseLight,
    onBackground = FgLight,
    surface = BaseLight,
    onSurface = FgLight,
    surfaceVariant = InsetLight,
    onSurfaceVariant = MutedLight,
    surfaceTint = Color.Transparent,
    surfaceBright = BaseLight,
    surfaceDim = Surface3Light,
    surfaceContainerLowest = BaseLight,
    surfaceContainerLow = BaseLight,
    surfaceContainer = BaseLight,
    surfaceContainerHigh = BaseLight,
    surfaceContainerHighest = Surface3Light,
    outline = BorderStrongLight,
    outlineVariant = BorderLight,
    error = ErrorLight,
    onError = White,
    errorContainer = ErrorSoftLight,
    onErrorContainer = ErrorLight,
    inverseSurface = FgLight,
    inverseOnSurface = BaseLight,
    scrim = Color(0xFF0E1B2E),
)

private val DarkColorScheme = darkColorScheme(
    primary = PrimaryDark,
    onPrimary = OnPrimaryDark,
    primaryContainer = PrimarySoftDark,
    onPrimaryContainer = PrimaryPressedDark,
    inversePrimary = Primary,
    secondary = NeutralStrongDark,
    onSecondary = BaseDark,
    secondaryContainer = Surface2Dark,
    onSecondaryContainer = NeutralStrongDark,
    tertiary = PrimaryPressedDark,
    onTertiary = OnPrimaryDark,
    tertiaryContainer = PrimarySoftDark,
    onTertiaryContainer = PrimaryPressedDark,
    background = BaseDark,
    onBackground = FgDark,
    surface = BaseDark,
    onSurface = FgDark,
    surfaceVariant = InsetDark,
    onSurfaceVariant = MutedDark,
    surfaceTint = Color.Transparent,
    surfaceBright = Surface2Dark,
    surfaceDim = Surface3Dark,
    surfaceContainerLowest = Surface3Dark,
    surfaceContainerLow = BaseDark,
    surfaceContainer = BaseDark,
    surfaceContainerHigh = BaseDark,
    surfaceContainerHighest = Surface2Dark,
    outline = BorderStrongDark,
    outlineVariant = BorderDark,
    error = ErrorDark,
    onError = OnPrimaryDark,
    errorContainer = ErrorSoftDark,
    onErrorContainer = ErrorDark,
    inverseSurface = FgDark,
    inverseOnSurface = BaseDark,
    scrim = Color(0xFF000000),
)

/** Tokens Material has no role for: soft UI shadows, wells, the accent gradient, status and channels. */
@Immutable
data class DrackColors(
    val isDark: Boolean,
    val base: Color,
    val inset: Color,
    val surface2: Color,
    val surface3: Color,
    val borderStrong: Color,
    val rule: Color,
    val softHighlight: Color,
    val softShade: Color,
    val softEdge: Color,
    val accentStart: Color,
    val accentEnd: Color,
    val warning: Color,
    val warningSoft: Color,
    val success: Color,
    val successSoft: Color,
    val danger: Color,
    val dangerSoft: Color,
    val info: Color,
    val infoSoft: Color,
    val shopee: Color,
    val tiktok: Color,
    val tokopedia: Color,
    val manual: Color,
)

private val LightDrackColors = DrackColors(
    isDark = false,
    base = BaseLight,
    inset = InsetLight,
    surface2 = Surface2Light,
    surface3 = Surface3Light,
    borderStrong = BorderStrongLight,
    rule = RuleLight,
    softHighlight = SoftHighlightLight,
    softShade = SoftShadeLight,
    softEdge = SoftEdgeLight,
    accentStart = AccentStart,
    accentEnd = AccentEnd,
    warning = WarningLight,
    warningSoft = WarningSoftLight,
    success = SuccessLight,
    successSoft = SuccessSoftLight,
    danger = ErrorLight,
    dangerSoft = ErrorSoftLight,
    info = InfoLight,
    infoSoft = InfoSoftLight,
    shopee = ChannelShopeeLight,
    tiktok = ChannelTiktokLight,
    tokopedia = ChannelTokopediaLight,
    manual = ChannelManualLight,
)

private val DarkDrackColors = DrackColors(
    isDark = true,
    base = BaseDark,
    inset = InsetDark,
    surface2 = Surface2Dark,
    surface3 = Surface3Dark,
    borderStrong = BorderStrongDark,
    rule = RuleDark,
    softHighlight = SoftHighlightDark,
    softShade = SoftShadeDark,
    softEdge = SoftEdgeDark,
    accentStart = AccentStartDark,
    accentEnd = AccentEndDark,
    warning = WarningDark,
    warningSoft = WarningSoftDark,
    success = SuccessDark,
    successSoft = SuccessSoftDark,
    danger = ErrorDark,
    dangerSoft = ErrorSoftDark,
    info = InfoDark,
    infoSoft = InfoSoftDark,
    shopee = ChannelShopeeDark,
    tiktok = ChannelTiktokDark,
    tokopedia = ChannelTokopediaDark,
    manual = ChannelManualDark,
)

val LocalDrackColors = staticCompositionLocalOf { LightDrackColors }

/** Shorthand for the extra tokens: `Drack.colors.inset`. */
object Drack {
    val colors: DrackColors
        @Composable get() = LocalDrackColors.current
}

// Web radius scale: 6 tags, 12 controls (buttons, inputs, segmented control), 20 panels,
// 24 bento tiles, dialogs and sheets. No pills.
val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(12.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(24.dp),
)

enum class ThemeMode(val label: String) { LIGHT("Terang"), DARK("Gelap"), SYSTEM("Sistem") }

/** Terang / Gelap / Sistem, like the web app's theme toggle. Stored on the device. */
object ThemePreference {
    private const val PREFS = "drack_omni_ui"
    private const val KEY = "theme_mode"
    private var prefs: SharedPreferences? = null
    var mode by mutableStateOf(ThemeMode.SYSTEM)
        private set

    fun init(context: Context) {
        if (prefs != null) return
        val p = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs = p
        mode = ThemeMode.entries.firstOrNull { it.name == p.getString(KEY, null) } ?: ThemeMode.SYSTEM
    }

    fun update(next: ThemeMode) {
        mode = next
        prefs?.edit { putString(KEY, next.name) }
    }
}

@Composable
fun DrackOmniTheme(
    darkTheme: Boolean? = null,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    remember(context) { ThemePreference.init(context); true }
    val dark = darkTheme ?: when (ThemePreference.mode) {
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    // Status and navigation bar icons follow the app theme (Terang/Gelap), not only the system one.
    val activity = context as? ComponentActivity
    if (activity != null) {
        DisposableEffect(activity, dark) {
            val transparent = android.graphics.Color.TRANSPARENT
            val style = if (dark) SystemBarStyle.dark(transparent) else SystemBarStyle.light(transparent, transparent)
            activity.enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
            onDispose { }
        }
    }
    CompositionLocalProvider(LocalDrackColors provides if (dark) DarkDrackColors else LightDrackColors) {
        MaterialTheme(
            colorScheme = if (dark) DarkColorScheme else LightColorScheme,
            typography = AppTypography,
            shapes = AppShapes,
            content = content,
        )
    }
}
