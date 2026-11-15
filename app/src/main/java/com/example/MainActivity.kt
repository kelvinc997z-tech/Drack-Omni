package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.example.ai.configureAppCheck
import com.example.ui.AppRoot
import com.example.ui.theme.DrackOmniTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureAppCheck(this, intent)
        enableEdgeToEdge()
        setContent {
            DrackOmniTheme {
                // Native Drack Omni app with built-in demo data; the web version opens from "Lainnya".
                AppRoot(webUrl = getString(R.string.base_url))
            }
        }
    }
}
