package com.example.ui.theme

import androidx.compose.ui.graphics.Color

// Drack Omni design tokens, matching the web app (web/app/globals.css, web/components/DESIGN.md):
// institutional bento + soft UI. One blue-grey base for page, tiles and bars; depth comes from a
// light shadow top-left and a dark one bottom-right; wells (inputs, selected tabs, chips) are
// pressed in. Colour beyond the blue is kept for status and channel marks.

// ---- Light -------------------------------------------------------------------
val BaseLight = Color(0xFFECF0F7)        // bg / surface: the one soft base
val InsetLight = Color(0xFFE1E7F1)       // wells: inputs, selected tabs, tracks, icon chips
val Surface2Light = Color(0xFFE3E9F3)    // quiet fills, row hover, subtotal rows
val Surface3Light = Color(0xFFD8E0EC)    // pressed, neutral tag, bar tracks
val FgLight = Color(0xFF0F1D33)          // body text (14.8:1 on base)
val MutedLight = Color(0xFF46526A)       // captions, labels (6.9:1 on base, 6.3:1 on inset)
val NeutralStrongLight = Color(0xFF2C3A50)
val BorderLight = Color(0xFFCBD4E2)      // hairlines between rows and around panels
val BorderStrongLight = Color(0xFF66718A) // control outlines (4.3:1 on base, 3.9:1 on inset)
val RuleLight = Color(0xFF0F1D33)        // statement rule under table headers

val Primary = Color(0xFF1E4FC2)          // 6.2:1 on base, white on it 7.1:1
val PrimaryPressed = Color(0xFF17357A)   // primary-hover
val PrimarySoft = Color(0xFFD8E2F6)      // primary on it 5.5:1
val OnPrimary = Color(0xFFFFFFFF)

val SoftHighlightLight = Color(0xF2FFFFFF)   // neu-light: white 95%
val SoftShadeLight = Color(0xF2C5CFDF)       // neu-dark: rgb(197 207 223 / .95)
val SoftEdgeLight = Color(0x8CFFFFFF)        // soft-line: faint light edge on raised surfaces

// ---- Dark --------------------------------------------------------------------
val BaseDark = Color(0xFF1C2538)
val InsetDark = Color(0xFF171F30)
val Surface2Dark = Color(0xFF222C42)
val Surface3Dark = Color(0xFF161E2F)
val FgDark = Color(0xFFE6EBF3)           // 12.8:1 on base
val MutedDark = Color(0xFFAAB6CA)        // 7.5:1 on base
val NeutralStrongDark = Color(0xFFC5CEDD)
val BorderDark = Color(0xFF2C3852)
val BorderStrongDark = Color(0xFF7A88A3) // 4.3:1 on base
val RuleDark = Color(0xFF8996AD)

val PrimaryDark = Color(0xFF8AAEFF)      // 7.0:1 on base
val PrimaryPressedDark = Color(0xFFA3C0FF)
val PrimarySoftDark = Color(0xFF22345C)
val OnPrimaryDark = Color(0xFF0A1220)

val SoftHighlightDark = Color(0x992E3B56)    // rgb(46 59 86 / .6)
val SoftShadeDark = Color(0xBF0A0E18)        // rgb(10 14 24 / .75)
val SoftEdgeDark = Color(0x0AFFFFFF)         // white 4%

// ---- Accent tile and brand (navy to blue) ------------------------------------
val AccentStart = Color(0xFF17357A)
val AccentEnd = Color(0xFF1E4FC2)
val AccentStartDark = Color(0xFF1D3D8F)
val AccentEndDark = Color(0xFF2A58C8)
val OnAccent = Color(0xFFFFFFFF)          // 11.5:1 navy end, 7.1:1 blue end
val OnAccentMuted = Color(0xFFDBE6FF)     // 5.7:1 at the blue end
val AccentChart = Color(0xFFC6D8FF)       // chart bars on the accent tile (5.0:1)
val AccentInset = Color(0x59081E5A)       // rgb(8 30 90 / .35): wells inside the accent tile
val BrandDot = Color(0xFF7FB0FF)          // logo: the light blue core of the "D"

// ---- Semantic tones: solid text value and a -soft tint, AA on both -----------
val WarningLight = Color(0xFF8A5300)
val WarningSoftLight = Color(0xFFFCF0DB)
val WarningDark = Color(0xFFEFB459)
val WarningSoftDark = Color(0xFF382A0F)
val SuccessLight = Color(0xFF0F6E47)
val SuccessSoftLight = Color(0xFFE6F4EC)
val SuccessDark = Color(0xFF5CCB92)
val SuccessSoftDark = Color(0xFF10301F)
val ErrorLight = Color(0xFFB3261E)
val ErrorSoftLight = Color(0xFFFCEBE9)
val ErrorDark = Color(0xFFF2918A)
val ErrorSoftDark = Color(0xFF3D1815)
val InfoLight = Color(0xFF0D6A8A)
val InfoSoftLight = Color(0xFFE3F2F8)
val InfoDark = Color(0xFF62C4E6)
val InfoSoftDark = Color(0xFF0E2C38)

// ---- Channel marks (toned to sit on the base; all at least 3.6:1 as marks) ----
val ChannelShopeeLight = Color(0xFFD94E2C)
val ChannelTiktokLight = Color(0xFF1B2333)
val ChannelTokopediaLight = Color(0xFF178A33)
val ChannelManualLight = Color(0xFF6B7A90)
val ChannelShopeeDark = Color(0xFFFF6A4A)
val ChannelTiktokDark = Color(0xFFE6E8EC)
val ChannelTokopediaDark = Color(0xFF34C24A)
val ChannelManualDark = Color(0xFF94A3B8)

val White = Color(0xFFFFFFFF)
