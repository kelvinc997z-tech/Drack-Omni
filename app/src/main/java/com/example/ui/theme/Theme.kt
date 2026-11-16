package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val LightColorScheme = lightColorScheme(
    primary = Primary,
    onPrimary = White,
    primaryContainer = PrimarySoft,
    onPrimaryContainer = OnPrimarySoft,
    inversePrimary = PrimaryDark,
    secondary = Color(0xFF5856D6), // Apple System Indigo
    onSecondary = White,
    secondaryContainer = Color(0xFFEEEEFC),
    onSecondaryContainer = Color(0xFF3634A3),
    tertiary = PrimaryPressed,
    onTertiary = White,
    background = BgLight,
    onBackground = FgLight,
    surface = SurfaceLight,
    onSurface = FgLight,
    surfaceVariant = Color(0xFFEEEEF3),
    onSurfaceVariant = MutedLight,
    surfaceTint = Color.Transparent,
    surfaceContainerLowest = SurfaceLight,
    surfaceContainerLow = SurfaceLight,
    surfaceContainer = SurfaceLight,
    surfaceContainerHigh = Color(0xFFF7F7FA),
    surfaceContainerHighest = SurfaceMutedLight,
    outline = BorderLight,
    outlineVariant = HairlineLight,
    error = ErrorLight,
    onError = White,
    errorContainer = Color(0xFFFFEBEA),
    onErrorContainer = Color(0xFF8E000C),
    inverseSurface = Color(0xFF1C1C1E),
    inverseOnSurface = White,
)

private val DarkColorScheme = darkColorScheme(
    primary = PrimaryDark,
    onPrimary = OnPrimaryDark,
    primaryContainer = PrimarySoftDark,
    onPrimaryContainer = OnPrimarySoftDark,
    inversePrimary = Primary,
    secondary = Color(0xFF5E5CE6),
    onSecondary = White,
    secondaryContainer = Color(0xFF23224A),
    onSecondaryContainer = Color(0xFFB7B6FF),
    tertiary = PrimaryDark,
    onTertiary = OnPrimaryDark,
    background = BgDark,
    onBackground = FgDark,
    surface = SurfaceDark,
    onSurface = FgDark,
    surfaceVariant = SurfaceMutedDark,
    onSurfaceVariant = MutedDark,
    surfaceTint = Color.Transparent,
    surfaceContainerLowest = BgDark,
    surfaceContainerLow = SurfaceDark,
    surfaceContainer = SurfaceDark,
    surfaceContainerHigh = SurfaceMutedDark,
    surfaceContainerHighest = Color(0xFF3A3A3C),
    outline = BorderDark,
    outlineVariant = HairlineDark,
    error = ErrorDark,
    onError = White,
    errorContainer = Color(0xFF3B1214),
    onErrorContainer = Color(0xFFFFB4AE),
    inverseSurface = Color(0xFFF2F2F7),
    inverseOnSurface = Color(0xFF1C1C1E),
)

// Apple continuous-corner radius scale.
val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(10.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun DrackOmniTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        typography = AppTypography,
        shapes = AppShapes,
        content = content,
    )
}
