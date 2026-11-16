package com.example.ui.theme

import androidx.compose.ui.graphics.Color

// Apple Human Interface Guidelines (Cupertino / iOS 18) semantic color tokens.
val Primary = Color(0xFF007AFF)          // Apple System Blue (Light)
val PrimaryPressed = Color(0xFF0051D5)   // Deep System Blue
val PrimarySoft = Color(0xFFEAF3FF)      // Subtle iOS Blue Tint Fill
val OnPrimarySoft = Color(0xFF0055B3)

val PrimaryDark = Color(0xFF0A84FF)      // Apple System Blue (Dark)
val OnPrimaryDark = Color(0xFFFFFFFF)
val PrimarySoftDark = Color(0xFF142B47)
val OnPrimarySoftDark = Color(0xFF70B8FF)

// iOS System Grouped backgrounds & elevated cards.
val BgLight = Color(0xFFF2F2F7)          // systemGroupedBackground
val SurfaceLight = Color(0xFFFFFFFF)     // secondarySystemGroupedBackground
val SurfaceMutedLight = Color(0xFFE5E5EA) // systemGray5 / segmented track
val FgLight = Color(0xFF1C1C1E)          // label
val MutedLight = Color(0xFF6C6C70)       // secondaryLabel
val BorderLight = Color(0xFFC7C7CC)      // systemGray3
val HairlineLight = Color(0xFFD1D1D6)    // separator

val BgDark = Color(0xFF000000)           // OLED pure black grouped background
val SurfaceDark = Color(0xFF1C1C1E)      // elevated dark card
val SurfaceMutedDark = Color(0xFF2C2C2E) // tertiarySystemGroupedBackground
val FgDark = Color(0xFFFFFFFF)           // label dark
val MutedDark = Color(0xFFAEAEB2)        // secondaryLabel dark
val BorderDark = Color(0xFF48484A)
val HairlineDark = Color(0xFF38383A)     // separator dark

// Frosted floating Apple-style tab bar tokens.
val NavBar = Color(0xF5FFFFFF)           // Translucent frosted white glass
val NavBarDarkTheme = Color(0xED1C1C1E)  // Translucent dark charcoal glass
val NavIcon = Color(0xFF8E8E93)          // Apple systemGray inactive icon
val NavActive = Primary

// Apple System semantic tones (AA contrast on light/dark cards).
val WarningLight = Color(0xFFB25000)
val WarningDark = Color(0xFFFF9F0A)
val SuccessLight = Color(0xFF1E7E34)
val SuccessDark = Color(0xFF30D158)
val ErrorLight = Color(0xFFD70015)
val ErrorDark = Color(0xFFFF453A)

val White = Color(0xFFFFFFFF)
