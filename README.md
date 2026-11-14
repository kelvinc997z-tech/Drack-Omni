# Drack Omni (Android)

Native Android application built with **Kotlin** and **Jetpack Compose** (Material 3), initialized from `kelvinc997z-tech/Drack-Omni`.

## Notes on Imported Repository

The imported repository (`kelvinc997z-tech/Drack-Omni`) contained only the starter `README.md` file and no existing application source code. This project scaffolds the complete native Android foundation so features can be added directly.

## Implemented Features

- **Overview Screen**: Displays the repository identity (`kelvinc997z-tech/Drack-Omni`), hero banner, starter status card, Android environment summary, and working actions to open the starter URL (`https://aistudio.google.com/apps`) or copy the repository slug to the clipboard.
- **README Inspector**: Renders the imported `README.md` content with a toggle to inspect the raw source in `JetBrains Mono`.
- **Adaptive Layout & Theme**: Supports `Compact` (`NavigationBar`) and `Medium`/`Expanded` (`NavigationRail`) window sizes, edge-to-edge insets, bundled Google Fonts (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`), and a custom adaptive launcher icon.

## Build Configuration

- **Package / Application ID**: `com.aistudio.drackomni.vqxkpm`
- **Namespace**: `com.example`
- **Compile / Target SDK**: 36 (`minSdk` 24)
- **Gradle / AGP**: Gradle 9.3.1, Android Gradle Plugin 9.1.1 (built-in Kotlin)
