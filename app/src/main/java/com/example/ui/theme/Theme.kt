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

// Blue + white palette; colors live in DrackColors.kt.
private val LightColorScheme = lightColorScheme(
    primary = Primary,
    onPrimary = White,
    primaryContainer = PrimarySoft,
    onPrimaryContainer = OnPrimarySoft,
    inversePrimary = PrimaryDark,
    secondary = PrimaryPressed,
    onSecondary = White,
    secondaryContainer = PrimarySoft,
    onSecondaryContainer = OnPrimarySoft,
    tertiary = PrimaryPressed,
    onTertiary = White,
    background = BgLight,
    onBackground = FgLight,
    surface = SurfaceLight,
    onSurface = FgLight,
    surfaceVariant = SurfaceMutedLight,
    onSurfaceVariant = MutedLight,
    surfaceTint = Primary,
    surfaceContainerLowest = SurfaceLight,
    surfaceContainerLow = SurfaceLight,
    surfaceContainer = SurfaceLight,
    surfaceContainerHigh = SurfaceLight,
    surfaceContainerHighest = SurfaceMutedLight,
    outline = BorderLight,
    outlineVariant = HairlineLight,
    error = ErrorLight,
    onError = White,
    errorContainer = Color(0xFFFCEBE9),
    onErrorContainer = Color(0xFF7A1A12),
    inverseSurface = NavBar,
    inverseOnSurface = FgDark
)

private val DarkColorScheme = darkColorScheme(
    primary = PrimaryDark,
    onPrimary = OnPrimaryDark,
    primaryContainer = PrimarySoftDark,
    onPrimaryContainer = OnPrimarySoftDark,
    inversePrimary = Primary,
    secondary = PrimaryDark,
    onSecondary = OnPrimaryDark,
    secondaryContainer = PrimarySoftDark,
    onSecondaryContainer = OnPrimarySoftDark,
    tertiary = PrimaryDark,
    onTertiary = OnPrimaryDark,
    background = BgDark,
    onBackground = FgDark,
    surface = SurfaceDark,
    onSurface = FgDark,
    surfaceVariant = SurfaceMutedDark,
    onSurfaceVariant = MutedDark,
    surfaceTint = PrimaryDark,
    surfaceContainerLowest = BgDark,
    surfaceContainerLow = SurfaceDark,
    surfaceContainer = SurfaceDark,
    surfaceContainerHigh = SurfaceMutedDark,
    surfaceContainerHighest = SurfaceMutedDark,
    outline = BorderDark,
    outlineVariant = HairlineDark,
    error = ErrorDark,
    onError = Color(0xFF3D0B07),
    errorContainer = Color(0xFF3D1815),
    onErrorContainer = Color(0xFFFFD9D4),
    inverseSurface = FgDark,
    inverseOnSurface = NavBar
)

val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun DrackOmniTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        typography = AppTypography,
        shapes = AppShapes,
        content = content
    )
}
