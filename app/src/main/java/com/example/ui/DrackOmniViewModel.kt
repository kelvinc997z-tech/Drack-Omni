package com.example.ui

import androidx.lifecycle.ViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

enum class DrackOmniTab {
    Overview,
    Readme
}

data class DrackOmniUiState(
    val selectedTab: DrackOmniTab = DrackOmniTab.Overview,
    val showRawReadmeSource: Boolean = false,
    val rawReadmeContent: String = IMPORTED_README_SOURCE
)

class DrackOmniViewModel : ViewModel() {
    private val _uiState = MutableStateFlow(DrackOmniUiState())
    val uiState: StateFlow<DrackOmniUiState> = _uiState.asStateFlow()

    fun selectTab(tab: DrackOmniTab) {
        _uiState.update { it.copy(selectedTab = tab) }
    }

    fun toggleRawReadmeSource() {
        _uiState.update { it.copy(showRawReadmeSource = !it.showRawReadmeSource) }
    }
}

private const val IMPORTED_README_SOURCE = """<div align="center">

<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />

  <h1>Built with AI Studio</h2>

  <p>The fastest path from prompt to production with Gemini.</p>

  <a href="https://aistudio.google.com/apps">Start building</a>

</div>"""
